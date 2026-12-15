import os
import uuid
import httpx
from fastapi import HTTPException

def _storage_config():
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "report-photos")
    if not url or not key:
        raise HTTPException(status_code=503, detail="Photo storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.")
    return url, key, bucket

async def upload_photo(image: bytes, mime_type: str) -> str:
    url, key, bucket = _storage_config()
    object_path = f"reports/{uuid.uuid4()}"
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{url}/storage/v1/object/{bucket}/{object_path}",
                content=image,
                headers={"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": mime_type, "x-upsert": "false"},
            )
            response.raise_for_status()
        return object_path
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Photo upload to Supabase Storage failed: {exc}") from exc

async def download_photo(object_path: str) -> bytes:
    url, key, bucket = _storage_config()
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(
            f"{url}/storage/v1/object/{bucket}/{object_path}",
            headers={"Authorization": f"Bearer {key}", "apikey": key},
        )
        response.raise_for_status()
        return response.content
