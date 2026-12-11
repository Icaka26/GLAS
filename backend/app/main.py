import hashlib
import json
import re
import secrets
from contextlib import asynccontextmanager
from datetime import timezone
from uuid import UUID, uuid4

import asyncpg
import httpx
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from redis.asyncio import Redis
from pydantic import EmailStr, ValidationError
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.ai_chat_service import chat_about_analysis
from app.ai_vision_service import analyze_image
from app.auto_sms_service import auto_send_sms
from app.config import Settings, get_settings
from app.geo_router_service import resolve_route
from app.geo_service import reverse_geocode
from app.email_dispatcher import dispatch_official_email
from app.models import (
    AnalysisChatResponse,
    AnalysisChatTurn,
    AnalysisResult,
    PasswordLoginRequest,
    PasswordLoginResponse,
    PublicMapReport,
    ReportCreated,
    ReportSummary,
    RoadContext,
    RouteDetails,
)
from app.storage_service import store_image
from app.security_utils import MAX_IMAGE_BYTES, sanitize_and_reencode
from app.privacy_guard import blur_privacy_regions

MAX_CHAT_TURNS_PER_ANALYSIS = 8
limiter = Limiter(key_func=get_remote_address)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is required.")
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is required.")
    app.state.db = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=5)
    app.state.redis = Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        await app.state.redis.ping()
        yield
    finally:
        await app.state.redis.aclose()
        await app.state.db.close()


app = FastAPI(title="ГЛАС API", version="1.0.0", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type", "X-Report-Token"],
)
app.add_middleware(SecurityHeadersMiddleware)


def get_db(request: Request) -> asyncpg.Pool:
    return request.app.state.db


def get_redis(request: Request) -> Redis:
    return request.app.state.redis


async def get_supabase_user(authorization: str | None, settings: Settings) -> tuple[UUID, str]:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase Auth is not configured.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="A Supabase access token is required.")

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={"Authorization": authorization, "apikey": settings.supabase_anon_key},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Supabase Auth could not be reached.") from exc

    if response.status_code in (401, 403):
        raise HTTPException(status_code=401, detail="The Supabase session is invalid or expired.")
    if response.status_code != 200:
        raise HTTPException(status_code=502, detail="Supabase Auth could not verify the session.")
    try:
        user = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="Supabase Auth returned an invalid response.") from exc
    if not isinstance(user, dict) or not user.get("email"):
        raise HTTPException(status_code=401, detail="The authenticated account has no email address.")
    try:
        user_id = UUID(user["id"])
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Supabase Auth returned an invalid user id.") from exc
    return user_id, str(user["email"]).strip().lower()


@app.get("/health")
async def health(db: asyncpg.Pool = Depends(get_db), redis: Redis = Depends(get_redis)):
    await db.fetchval("SELECT 1")
    await redis.ping()
    return {"status": "ok"}


@app.get("/api/v1/app-config")
async def public_app_config(settings: Settings = Depends(get_settings)):
    return {
        "live_dispatch_enabled": settings.legal_review_complete,
        "test_delivery_enabled": settings.enable_test_delivery,
    }


@app.post("/api/v1/auth/password", response_model=PasswordLoginResponse)
async def password_login(
    payload: PasswordLoginRequest,
    request: Request,
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
):
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Supabase Auth is not configured.")

    client_ip = request.client.host if request.client else "unknown"
    ip_hash = hashlib.sha256(client_ip.encode("utf-8")).hexdigest()
    ip_key = f"auth:password:ip:{ip_hash}"
    ip_requests = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        ip_key,
        settings.auth_password_ip_window_seconds,
    )
    if ip_requests > settings.auth_password_ip_max_requests:
        retry_after = max(1, await redis.ttl(ip_key))
        raise HTTPException(
            status_code=429,
            detail="Твърде много опити за вход от тази мрежа. Опитайте отново по-късно.",
            headers={"Retry-After": str(retry_after)},
        )

    email = str(payload.email).strip().lower()
    email_hash = hashlib.sha256(email.encode("utf-8")).hexdigest()
    attempts_key = f"auth:password:attempts:{email_hash}"
    lock_key = f"auth:password:lock:{email_hash}"
    lock_ttl = await redis.ttl(lock_key)
    if lock_ttl > 0:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Входът е блокиран след {settings.auth_password_max_failures} неуспешни опита. "
                f"Опитайте отново след {max(1, (lock_ttl + 59) // 60)} минути."
            ),
            headers={"Retry-After": str(lock_ttl)},
        )

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password",
                headers={"apikey": settings.supabase_anon_key},
                json={"email": email, "password": payload.password.get_secret_value()},
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Supabase Auth could not be reached.") from exc

    try:
        auth_result = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="Supabase Auth returned an invalid response.") from exc
    if not isinstance(auth_result, dict):
        raise HTTPException(status_code=502, detail="Supabase Auth returned an invalid response.")

    if response.status_code in (400, 401):
        error_code = str(auth_result.get("code") or auth_result.get("error_code") or "").lower()
        error_message = str(
            auth_result.get("msg") or auth_result.get("message") or auth_result.get("error_description") or ""
        ).lower()
        if error_code == "email_not_confirmed" or "email not confirmed" in error_message:
            raise HTTPException(status_code=403, detail="Потвърдете имейла си с кода, преди да влезете.")
        if error_code in ("invalid_credentials", "invalid_grant") or "invalid login credentials" in error_message:
            attempts = await redis.eval(
                "local count = redis.call('INCR', KEYS[1]); "
                "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
                "return count",
                1,
                attempts_key,
                settings.auth_password_lockout_seconds,
            )
            if attempts >= settings.auth_password_max_failures:
                await redis.set(lock_key, "1", ex=settings.auth_password_lockout_seconds)
                await redis.delete(attempts_key)
                raise HTTPException(
                    status_code=429,
                    detail=(
                        f"Входът е блокиран след {settings.auth_password_max_failures} неуспешни опита. "
                        f"Опитайте отново след {max(1, (settings.auth_password_lockout_seconds + 59) // 60)} минути."
                    ),
                    headers={"Retry-After": str(settings.auth_password_lockout_seconds)},
                )
            raise HTTPException(status_code=401, detail="Имейлът или паролата са невалидни.")

    if response.status_code == 429:
        raise HTTPException(status_code=429, detail="Supabase временно ограничи опитите за вход.")
    if response.status_code != 200:
        raise HTTPException(status_code=502, detail="Supabase Auth не успя да обработи входа.")

    access_token = auth_result.get("access_token")
    refresh_token = auth_result.get("refresh_token")
    if not isinstance(access_token, str) or not isinstance(refresh_token, str):
        raise HTTPException(status_code=502, detail="Supabase Auth returned an incomplete session.")

    await redis.delete(attempts_key)
    return PasswordLoginResponse(access_token=access_token, refresh_token=refresh_token)


@app.post("/api/v1/reports/analyze", response_model=AnalysisResult)
async def analyze_report(
    request: Request,
    image: UploadFile = File(...),
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
):
    client_ip = request.client.host if request.client else "unknown"
    ip_hash = hashlib.sha256(client_ip.encode("utf-8")).hexdigest()
    rate_key = f"rate:analyze:{ip_hash}"
    request_count = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        rate_key,
        settings.ai_vision_per_ip_window_seconds,
    )
    if request_count > settings.ai_vision_per_ip_max_requests:
        retry_after = max(1, await redis.ttl(rate_key))
        raise HTTPException(status_code=429, detail="Твърде много анализи. Опитайте отново по-късно.", headers={"Retry-After": str(retry_after)})

    daily_key = f"rate:analyze:global:{__import__('datetime').datetime.now(__import__('datetime').timezone.utc).strftime('%Y-%m-%d')}"
    daily_count = await redis.incr(daily_key)
    if daily_count == 1:
        await redis.expire(daily_key, 86400)
    if daily_count > settings.ai_vision_daily_quota:
        raise HTTPException(status_code=429, detail="Дневният лимит за AI анализи е достигнат.")

    content = await image.read(MAX_IMAGE_BYTES + 1)
    try:
        content, safe_mime = sanitize_and_reencode(content, image.content_type or "")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    original_digest = hashlib.sha256(content).hexdigest()
    content, safe_mime = blur_privacy_regions(content)

    location = await reverse_geocode(settings, latitude, longitude)
    diagnosis = await analyze_image(
        settings,
        content,
        safe_mime,
        {"latitude": latitude, "longitude": longitude, "address": location.address},
    )
    analysis_id = uuid4()
    infrastructure_domain = diagnosis["infrastructure_domain"]
    if diagnosis["emergency"] or infrastructure_domain == "emergency_112":
        route = RouteDetails(
            institution="Спешен случай — обадете се на 112",
            email="",
            municipality=location.municipality,
            verified=True,
            available=False,
            note="Изпращането към комунални служби е блокирано за този сигнал.",
        )
        return AnalysisResult(
            analysis_id=analysis_id,
            category="unknown",
            severity=diagnosis["severity"],
            confidence=diagnosis["confidence"],
            explanation_bg=diagnosis["explanation_bg"],
            explanation_en=diagnosis["explanation_en"],
            complaint_bg="",
            location=location,
            route=route,
            emergency=True,
            emergency_reason=diagnosis["emergency_reason"],
            photo_assessment=diagnosis["photo_assessment"],
            photo_assessment_note_bg=diagnosis["photo_assessment_note_bg"],
            infrastructure_domain="emergency_112",
            technical_risk_note_bg=diagnosis["technical_risk_note_bg"],
        )

    category = diagnosis["category"]
    route_options = {}
    if category == "municipal":
        route_options = {
            context: resolve_route(category, location, context)
            for context in ("local_road", "national_road", "other")
        }
        route = route_options["other"]
    else:
        route = resolve_route(category, location)
    draft = {
        "category": category,
        "severity": diagnosis["severity"],
        "confidence": diagnosis["confidence"],
        "explanation_bg": diagnosis["explanation_bg"],
        "explanation_en": diagnosis["explanation_en"],
        "complaint_bg": diagnosis["complaint_bg"],
        "photo_assessment": diagnosis["photo_assessment"],
        "photo_assessment_note_bg": diagnosis["photo_assessment_note_bg"],
        "infrastructure_domain": infrastructure_domain,
        "technical_risk_note_bg": diagnosis["technical_risk_note_bg"],
        "location": location.model_dump(),
        "route": route.model_dump(),
        "route_options": {key: value.model_dump() for key, value in route_options.items()},
        "latitude": latitude,
        "longitude": longitude,
        "image_sha256": original_digest,
        "image_mime_type": safe_mime,
    }
    await redis.set(f"analysis:{analysis_id}", json.dumps(draft, ensure_ascii=False), ex=86400)
    return AnalysisResult(analysis_id=analysis_id, **{key: draft[key] for key in (
        "category", "severity", "confidence", "explanation_bg", "explanation_en",
        "complaint_bg", "location", "route", "photo_assessment", "photo_assessment_note_bg",
    )}, route_options=route_options,
        infrastructure_domain=infrastructure_domain,
        technical_risk_note_bg=diagnosis["technical_risk_note_bg"])


@app.post("/api/v1/reports/{analysis_id}/chat", response_model=AnalysisChatResponse)
async def discuss_analysis(
    analysis_id: UUID,
    request: Request,
    image: UploadFile = File(...),
    message: str = Form(..., min_length=1, max_length=1000),
    history_json: str = Form("[]", max_length=10000),
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
):
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"rate:chat:{client_ip}"
    request_count = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        rate_key,
        60,
    )
    if request_count > 12:
        raise HTTPException(status_code=429, detail="Твърде много съобщения. Опитайте отново след минута.")
    if not message.strip():
        raise HTTPException(status_code=422, detail="Въведете въпрос за анализа.")

    raw_draft = await redis.get(f"analysis:{analysis_id}")
    if not raw_draft:
        raise HTTPException(status_code=410, detail="Този анализ е изтекъл. Анализирайте снимката отново.")
    draft = json.loads(raw_draft)

    content = await image.read(MAX_IMAGE_BYTES + 1)
    try:
        content, safe_mime = sanitize_and_reencode(content, image.content_type or "")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if safe_mime != draft["image_mime_type"] or hashlib.sha256(content).hexdigest() != draft["image_sha256"]:
        raise HTTPException(status_code=422, detail="The photo differs from the analyzed image. Analyze it again.")

    try:
        raw_history = json.loads(history_json)
        if not isinstance(raw_history, list) or len(raw_history) > 8:
            raise ValueError("Invalid history length")
        history = [AnalysisChatTurn.model_validate(turn) for turn in raw_history]
    except (json.JSONDecodeError, TypeError, ValueError, ValidationError) as exc:
        raise HTTPException(status_code=422, detail="Chat history is invalid.") from exc

    chat_count = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        f"analysis-chat-count:{analysis_id}",
        86400,
    )
    if chat_count > MAX_CHAT_TURNS_PER_ANALYSIS:
        raise HTTPException(status_code=429, detail="Достигнат е лимитът от въпроси за този анализ.")

    reply = await chat_about_analysis(
        settings,
        draft,
        content,
        safe_mime,
        history,
        message.strip(),
    )
    return AnalysisChatResponse(reply=reply)


@app.post("/api/v1/reports", response_model=ReportCreated, status_code=201)
@app.post("/api/v1/reports/submit", response_model=ReportCreated, status_code=201)
@limiter.limit("3/hour")
async def create_report(
    request: Request,
    background_tasks: BackgroundTasks,
    analysis_id: UUID = Form(...),
    reporter_email: EmailStr = Form(...),
    reporter_phone: str = Form(...),
    complaint_bg: str = Form(..., min_length=10, max_length=5000),
    image: UploadFile = File(...),
    road_context: RoadContext | None = Form(None),
    test_delivery: bool = Form(False),
    authorization: str | None = Header(None),
    db: asyncpg.Pool = Depends(get_db),
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
):
    if not re.fullmatch(r"\+359[0-9]{8,9}", reporter_phone):
        raise HTTPException(status_code=422, detail="Телефонът трябва да е във формат +359xxxxxxxx.")
    client_ip = request.client.host if request.client else "unknown"
    ip_hash = hashlib.sha256(client_ip.encode("utf-8")).hexdigest()
    email_limit_key = f"rate:email:ip:{ip_hash}"
    email_count = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        email_limit_key,
        settings.email_per_ip_window_seconds,
    )
    if email_count > settings.email_per_ip_max_requests:
        retry_after = max(1, await redis.ttl(email_limit_key))
        raise HTTPException(status_code=429, detail="Твърде много изпратени сигнали от тази мрежа.", headers={"Retry-After": str(retry_after)})

    submitter_id = None
    if authorization:
        submitter_id, account_email = await get_supabase_user(authorization, settings)
        if str(reporter_email).strip().lower() != account_email:
            raise HTTPException(status_code=422, detail="Използвайте имейла на профила си за този сигнал.")

    raw_draft = await redis.get(f"analysis:{analysis_id}")
    if not raw_draft:
        raise HTTPException(status_code=410, detail="This analysis has expired. Analyze the photo again.")
    draft = json.loads(raw_draft)
    if draft.get("infrastructure_domain") == "emergency_112":
        raise HTTPException(status_code=403, detail="Сигналите за спешни случаи се блокират и не се изпращат.")
    if test_delivery and not settings.enable_test_delivery:
        raise HTTPException(status_code=403, detail="Тестовата доставка е изключена от конфигурацията.")
    if not test_delivery and not settings.legal_review_complete:
        raise HTTPException(
            status_code=503,
            detail="Реалното изпращане е спряно, докато известието и контактът на администратора не бъдат прегледани.",
        )
    if draft["category"] == "municipal":
        if road_context is None and not test_delivery:
            raise HTTPException(status_code=422, detail="Изберете вида на пътя или инфраструктурата.")
        route = draft.get("route_options", {}).get(road_context or "other")
        if route is None:
            raise HTTPException(status_code=422, detail="Избраният маршрут не е наличен за този анализ.")
    else:
        if road_context is not None:
            raise HTTPException(status_code=422, detail="Изборът на вид път не е приложим към тази категория.")
        route = draft["route"]
    if not test_delivery and (not route["available"] or not route["verified"] or not route["email"]):
        raise HTTPException(
            status_code=422,
            detail=route["note"] or "No verified institution is available for this location.",
        )
    if test_delivery and not (settings.smtp_host and settings.smtp_from_email):
        raise HTTPException(status_code=503, detail="Тестовата поща не е конфигурирана.")
    content = await image.read(MAX_IMAGE_BYTES + 1)
    try:
        content, safe_mime = sanitize_and_reencode(content, image.content_type or "")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if safe_mime != draft["image_mime_type"] or hashlib.sha256(content).hexdigest() != draft["image_sha256"]:
        raise HTTPException(status_code=422, detail="The photo differs from the analyzed image. Analyze it again.")
    content, safe_mime = blur_privacy_regions(content)
    image_path = await store_image(settings, content, safe_mime)

    template_type = route.get("template_type")
    institution_row = None
    if not test_delivery:
        institution_row = await db.fetchrow(
            """
            SELECT name, email, template_type, duty_phone
            FROM institutions
            WHERE email=$1 AND verified=TRUE
            """,
            route["email"],
        )
        if institution_row is None:
            raise HTTPException(status_code=422, detail="Официалният получател не е наличен в проверения справочник.")
        template_type = institution_row["template_type"]
    if template_type not in ("VIK", "ELECTRICITY", "MUNICIPALITY_APK", "ROAD_API"):
        raise HTTPException(status_code=422, detail="Не е определен официален шаблон за институцията.")

    tracking_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(tracking_token.encode("utf-8")).hexdigest()
    location = draft["location"]
    delivery_email = settings.smtp_from_email if test_delivery else route["email"]
    delivery_institution = "ГЛАС — тестова доставка" if test_delivery else route["institution"]
    intended_email = route["email"] if test_delivery else None
    created = await db.fetchrow(
        """
        INSERT INTO reports (
            email, reporter_phone, reporter_email, category, severity, confidence, explanation_bg, explanation_en,
            complaint_bg, institution, institution_email, intended_institution_email, is_test, municipality, settlement,
            street, address, latitude, longitude, location, image_path, access_token_hash, submitter_id,
            infrastructure_domain, technical_risk_note_bg, road_ref, email_template_used, sms_status
        ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
            ST_SetSRID(ST_MakePoint($19, $18), 4326)::geography,$20,$21,$22,$23,$24,$25,$26,$27,$28
        )
        RETURNING id, status, institution, institution_email, created_at, email_template_used, sms_status
        """,
        str(reporter_email).strip().lower(),
        reporter_phone,
        str(reporter_email).strip().lower(),
        draft["category"],
        draft["severity"],
        draft["confidence"],
        draft["explanation_bg"],
        draft["explanation_en"],
        complaint_bg.strip(),
        delivery_institution,
        delivery_email,
        intended_email,
        test_delivery,
        location["municipality"],
        location["settlement"],
        location["street"],
        location["address"],
        draft["latitude"],
        draft["longitude"],
        image_path,
        token_hash,
        submitter_id,
        draft["infrastructure_domain"],
        draft["technical_risk_note_bg"],
        location["road_ref"],
        template_type,
        "Pending" if not test_delivery else "Not Applicable",
    )
    await redis.delete(f"analysis:{analysis_id}")

    report_for_dispatch = {
        **dict(created),
        "category": draft["category"],
        "severity": draft["severity"],
        "complaint_bg": complaint_bg.strip(),
        "email": str(reporter_email).strip().lower(),
        "reporter_email": str(reporter_email).strip().lower(),
        "reporter_phone": reporter_phone,
        "municipality": location["municipality"],
        "settlement": location["settlement"],
        "street": location["street"],
        "address": location["address"],
        "latitude": draft["latitude"],
        "longitude": draft["longitude"],
        "road_ref": location["road_ref"],
        "technical_risk_note_bg": draft["technical_risk_note_bg"],
        "infrastructure_domain": draft["infrastructure_domain"],
        "is_test": test_delivery,
    }
    institution_for_dispatch = dict(institution_row) if institution_row is not None else {
        "name": delivery_institution,
        "email": delivery_email,
        "template_type": template_type,
        "duty_phone": None,
    }
    background_tasks.add_task(
        dispatch_official_email,
        settings,
        report_for_dispatch,
        content,
        safe_mime,
        db,
    )
    if not test_delivery:
        background_tasks.add_task(
            auto_send_sms,
            settings,
            report_for_dispatch,
            institution_for_dispatch,
            db,
        )

    return ReportCreated(
        id=created["id"],
        status=created["status"],
        institution=created["institution"],
        institution_email=created["institution_email"],
        created_at=created["created_at"].astimezone(timezone.utc).isoformat(),
        tracking_token=tracking_token,
        test_delivery=test_delivery,
        template_type=template_type,
    )


@app.post("/api/v1/reports/confirm")
async def confirm_nearby_report(
    request: Request,
    report_id: UUID = Form(...),
    device_id: str = Form(..., min_length=8, max_length=128),
    db: asyncpg.Pool = Depends(get_db),
):
    exists = await db.fetchval("SELECT 1 FROM reports WHERE id=$1 AND status IN ('AI Analyzed','Dispatched','Acknowledged')", report_id)
    if not exists:
        raise HTTPException(status_code=404, detail="Сигналът не е активен.")
    device_hash = hashlib.sha256(device_id.encode("utf-8")).hexdigest()
    try:
        await db.execute(
            "INSERT INTO report_confirmations(report_id, device_hash) VALUES ($1,$2)",
            report_id,
            device_hash,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Това устройство вече е потвърдило проблема.")
    count = await db.fetchval("SELECT confirmation_count FROM reports WHERE id=$1", report_id)
    return {"report_id": str(report_id), "confirmation_count": count}


@app.post("/api/v1/reports/cluster")
async def find_duplicate_cluster(
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    category: str = Form(...),
    db: asyncpg.Pool = Depends(get_db),
):
    if category not in ("electricity", "water", "municipal"):
        raise HTTPException(status_code=422, detail="Невалидна категория.")
    row = await db.fetchrow(
        """
        SELECT id, category, status, confirmation_count, created_at
        FROM reports
        WHERE category=$1
          AND status IN ('AI Analyzed','Dispatched','Acknowledged')
          AND ST_DWithin(location, ST_SetSRID(ST_MakePoint($3,$2),4326)::geography,50)
        ORDER BY created_at DESC
        LIMIT 1
        """,
        category,
        latitude,
        longitude,
    )
    if not row:
        return {"cluster": None}
    return {
        "cluster": {
            "report_id": str(row["id"]),
            "confirmation_count": row["confirmation_count"],
            "status": row["status"],
            "created_at": row["created_at"].astimezone(timezone.utc).isoformat(),
        }
    }


@app.get("/api/v1/reports/{report_id}/status")
async def report_status(
    report_id: UUID,
    x_report_token: str = Header(..., alias="X-Report-Token"),
    db: asyncpg.Pool = Depends(get_db),
):
    token_hash = hashlib.sha256(x_report_token.encode("utf-8")).hexdigest()
    row = await db.fetchrow(
        """
        SELECT status, updated_at, institution, email_template_used, sms_status
        FROM reports WHERE id=$1 AND access_token_hash=$2
        """,
        report_id,
        token_hash,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Report not found.")
    return {
        "id": str(report_id),
        "status": row["status"],
        "updated_at": row["updated_at"].isoformat(),
        "institution": row["institution"],
        "template_type": row["email_template_used"],
        "sms_status": row["sms_status"],
    }


@app.get("/api/v1/reports", response_model=list[ReportSummary])
async def report_history(
    authorization: str | None = Header(None),
    db: asyncpg.Pool = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    submitter_id, _ = await get_supabase_user(authorization, settings)
    rows = await db.fetch(
        """
        SELECT id, category, severity, status, institution, municipality, address, created_at,
               email_template_used AS template_type, email_template_used, sms_status
        FROM reports WHERE submitter_id=$1 ORDER BY created_at DESC LIMIT 100
        """,
        submitter_id,
    )
    return [
        ReportSummary(
            id=row["id"],
            category=row["category"],
            severity=row["severity"],
            status=row["status"],
            institution=row["institution"],
            municipality=row["municipality"],
            address=row["address"],
            created_at=row["created_at"].astimezone(timezone.utc).isoformat(),
            template_type=row["template_type"],
            email_template_used=row["email_template_used"],
            sms_status=row["sms_status"],
        )
        for row in rows
    ]


@app.get("/api/v1/map/reports", response_model=list[PublicMapReport])
async def public_map_reports(
    request: Request,
    db: asyncpg.Pool = Depends(get_db),
    redis: Redis = Depends(get_redis),
):
    client_ip = request.client.host if request.client else "unknown"
    ip_hash = hashlib.sha256(client_ip.encode("utf-8")).hexdigest()
    rate_key = f"rate:public-map:{ip_hash}"
    request_count = await redis.eval(
        "local count = redis.call('INCR', KEYS[1]); "
        "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; "
        "return count",
        1,
        rate_key,
        60,
    )
    if request_count > 60:
        retry_after = max(1, await redis.ttl(rate_key))
        raise HTTPException(
            status_code=429,
            detail="Твърде много заявки към картата. Опитайте отново след минута.",
            headers={"Retry-After": str(retry_after)},
        )

    rows = await db.fetch(
        """
        SELECT category, severity, status, municipality,
               ROUND(latitude::numeric, 2)::double precision AS latitude,
               ROUND(longitude::numeric, 2)::double precision AS longitude,
               created_at
        FROM reports
        WHERE created_at >= NOW() - INTERVAL '24 hours'
          AND is_test = FALSE
          AND latitude BETWEEN 41.235 AND 44.217
          AND longitude BETWEEN 22.357 AND 28.61
        ORDER BY created_at DESC
        """
    )
    return [
        PublicMapReport(
            category=row["category"],
            severity=row["severity"],
            status=row["status"],
            municipality=row["municipality"],
            latitude=row["latitude"],
            longitude=row["longitude"],
            created_at=row["created_at"].astimezone(timezone.utc).isoformat(),
        )
        for row in rows
    ]
