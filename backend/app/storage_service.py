from pathlib import Path
from uuid import uuid4

import httpx
from fastapi import HTTPException

from app.config import Settings


async def store_image(settings: Settings, image: bytes, mime_type: str) -> str:
    extension = "jpg" if mime_type == "image/jpeg" else "png"
    path = f"{uuid4()}.{extension}"
    if settings.supabase_url and settings.supabase_service_role_key:
        url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/{settings.supabase_storage_bucket}/{path}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "apikey": settings.supabase_service_role_key,
            "Content-Type": mime_type,
            "x-upsert": "false",
        }
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.post(url, content=image, headers=headers)
                response.raise_for_status()
            return f"supabase:{path}"
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail="Could not store the report photo in Supabase Storage.") from exc
    target = Path(settings.local_upload_dir)
    target.mkdir(parents=True, exist_ok=True)
    (target / path).write_bytes(image)
    return f"local:{path}"


async def load_image(settings: Settings, image_path: str) -> tuple[bytes, str]:
    storage_type, _, path = image_path.partition(":")
    if storage_type == "local":
        content = (Path(settings.local_upload_dir) / path).read_bytes()
        mime_type = "image/png" if path.endswith(".png") else "image/jpeg"
        return content, mime_type
    if storage_type == "supabase" and settings.supabase_url and settings.supabase_service_role_key:
        url = (
            f"{settings.supabase_url.rstrip('/')}/storage/v1/object/"
            f"{settings.supabase_storage_bucket}/{path}"
        )
        headers = {
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "apikey": settings.supabase_service_role_key,
        }
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
        return response.content, response.headers.get("content-type", "image/jpeg")
    raise RuntimeError("The report photo storage configuration is incomplete.")
