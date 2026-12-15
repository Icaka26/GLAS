import os
import hmac
from uuid import UUID
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from redis import Redis
from rq import Queue
import httpx
import database
from ai_vision_service import analyze_image
from analysis_tokens import issue_analysis_token, verify_analysis_token
from geo_router_service import route
from geo_service import reverse_geocode
from models import AnalyzeResponse, ComplaintInput, ReportSummary, SubmitResponse
from storage_service import upload_photo
from email_dispatcher import dispatch_email

MAX_IMAGE_BYTES = 10 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}

@asynccontextmanager
async def lifespan(_: FastAPI):
    await database.connect()
    yield
    await database.close()

app = FastAPI(title="SignalBG API", version="1.0.0", lifespan=lifespan)
origins = [item.strip() for item in os.getenv("CORS_ORIGINS", "http://localhost:8081").split(",") if item.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

async def _image_upload(photo: UploadFile) -> tuple[bytes, str]:
    mime = photo.content_type or ""
    if mime not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")
    image = await photo.read(MAX_IMAGE_BYTES + 1)
    if not image:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")
    if len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 10 MB or smaller.")
    return image, mime

@app.get("/health")
async def health():
    try:
        await database.get_pool().fetchval("SELECT 1")
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database is unavailable: {exc}") from exc
    return {"status": "ok", "service": "signalbg-api"}

@app.post("/api/v1/reports/analyze", response_model=AnalyzeResponse)
async def analyze(
    photo: UploadFile = File(...),
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    language: str = Form("bg", pattern="^(bg|en)$"),
):
    image, mime = await _image_upload(photo)
    diagnosis = await analyze_image(image, mime, language)
    address = await reverse_geocode(latitude, longitude)
    routing = None if diagnosis.emergency else route(diagnosis.category, address)
    return AnalyzeResponse(
        diagnosis=diagnosis, address=address, routing=routing,
        maps_url=f"https://maps.google.com/?q={latitude},{longitude}",
        analysis_token=issue_analysis_token(image, latitude, longitude, diagnosis, address),
    )

@app.post("/api/v1/reports", response_model=SubmitResponse)
async def submit_report(
    report_data: str = Form(...),
    photo: UploadFile = File(...),
):
    try:
        data = ComplaintInput.model_validate_json(report_data)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid report data: {exc}") from exc
    if data.diagnosis.emergency:
        raise HTTPException(status_code=409, detail="Emergency content must not be routed. Call 112 immediately.")
    image, mime = await _image_upload(photo)
    verify_analysis_token(
        data.analysis_token, image, data.latitude, data.longitude, data.diagnosis, data.address,
    )
    routing = route(data.diagnosis.category, data.address)
    photo_path = await upload_photo(image, mime)
    address_json = data.address.model_dump_json()
    pool = database.get_pool()
    try:
        record = await pool.fetchrow(
            """INSERT INTO reports
               (category, severity, confidence, explanation, complaint, language, institution,
                recipient_email, reply_to_email, address, photo_path, geom, status)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,
                       ST_SetSRID(ST_MakePoint($12,$13),4326),'ai_analyzed')
               RETURNING id""",
            data.diagnosis.category, data.diagnosis.severity, data.diagnosis.confidence,
            data.diagnosis.explanation, data.complaint, data.language, routing.institution,
            str(routing.recipient_email) if routing.recipient_email else None,
            str(data.reply_to_email), address_json, photo_path, data.longitude, data.latitude,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Could not persist report: {exc}") from exc
    await pool.execute(
        "INSERT INTO report_status_events (report_id, status, detail) VALUES ($1, 'ai_analyzed', 'Citizen reviewed and submitted the analyzed report')",
        record["id"],
    )

    job_payload = {
        "id": str(record["id"]), "category": data.diagnosis.category,
        "severity": data.diagnosis.severity, "explanation": data.diagnosis.explanation,
        "complaint": data.complaint, "institution": routing.institution,
        "recipient_email": str(routing.recipient_email) if routing.recipient_email else None,
        "reply_to_email": str(data.reply_to_email), "address": data.address.model_dump(),
        "latitude": data.latitude, "longitude": data.longitude,
    }
    if routing.recipient_email:
        try:
            queue = Queue("signalbg", connection=Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0")))
            queue.enqueue(dispatch_email, job_payload, photo_path, mime, job_timeout=120)
        except Exception as exc:
            raise HTTPException(status_code=503, detail=f"Report {record['id']} was saved but could not be queued for email dispatch: {exc}") from exc
    return SubmitResponse(
        id=str(record["id"]), status="queued" if routing.recipient_email else "saved", institution=routing.institution,
        recipient_email=routing.recipient_email,
        message="Сигналът е запазен и поставен на опашка за изпращане." if routing.recipient_email else "Сигналът е запазен, но няма потвърден имейл за автоматично изпращане до тази община.",
    )

async def authenticated_email(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Supabase access token is required.")
    base = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_ANON_KEY", "")
    if not base or not key:
        raise HTTPException(status_code=503, detail="Supabase Auth is not configured.")
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(
                f"{base}/auth/v1/user",
                headers={"Authorization": authorization, "apikey": key},
            )
            response.raise_for_status()
            email = response.json().get("email")
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=401, detail="Supabase access token is invalid or expired.") from exc
    if not email:
        raise HTTPException(status_code=401, detail="Authenticated Supabase account has no email.")
    return email

@app.get("/api/v1/reports/mine", response_model=list[ReportSummary])
async def my_reports(email: str = Depends(authenticated_email)):
    records = await database.get_pool().fetch(
        """SELECT id, status, category, severity, explanation, institution, created_at
           FROM reports WHERE lower(reply_to_email)=lower($1) ORDER BY created_at DESC LIMIT 100""",
        email,
    )
    return [dict(row) for row in records]

@app.post("/api/v1/internal/reports/{report_id}/acknowledge")
async def acknowledge_report(
    report_id: UUID,
    admin_token: str | None = Header(default=None, alias="X-Dispatch-Admin-Token"),
):
    expected = os.getenv("DISPATCH_ADMIN_TOKEN", "")
    if len(expected) < 32:
        raise HTTPException(status_code=503, detail="DISPATCH_ADMIN_TOKEN must be configured with at least 32 characters.")
    if not admin_token or not hmac.compare_digest(admin_token, expected):
        raise HTTPException(status_code=401, detail="Invalid dispatch administration token.")
    pool = database.get_pool()
    async with pool.acquire() as connection:
        async with connection.transaction():
            updated = await connection.fetchrow(
                "UPDATE reports SET status='acknowledged', updated_at=NOW() WHERE id=$1 AND status='dispatched' RETURNING id",
                report_id,
            )
            if updated is None:
                status = await connection.fetchval("SELECT status FROM reports WHERE id=$1", report_id)
                if status is None:
                    raise HTTPException(status_code=404, detail="Report not found.")
                raise HTTPException(status_code=409, detail=f"Report cannot be acknowledged from status '{status}'.")
            await connection.execute(
                "INSERT INTO report_status_events (report_id, status, detail) VALUES ($1, 'acknowledged', 'Acknowledgement recorded by an authorized operator')",
                report_id,
            )
    return {"id": str(report_id), "status": "acknowledged"}
