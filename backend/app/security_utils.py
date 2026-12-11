import io
from typing import Literal

from PIL import Image, UnidentifiedImageError

MAX_IMAGE_BYTES = 6 * 1024 * 1024
AllowedMime = Literal["image/jpeg", "image/png", "image/webp"]


def sanitize_and_reencode(uploaded_bytes: bytes, declared_mime: str) -> tuple[bytes, AllowedMime]:
    if len(uploaded_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Снимката надхвърля ограничението от 6 MB.")
    if len(uploaded_bytes) == 0:
        raise ValueError("Снимката е празна.")

    try:
        with Image.open(io.BytesIO(uploaded_bytes)) as source:
            source.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("Файлът не е валидно JPEG, PNG или WebP изображение.") from exc

    try:
        with Image.open(io.BytesIO(uploaded_bytes)) as source:
            if source.format not in ("JPEG", "PNG", "WEBP"):
                raise ValueError("Разрешени са само JPEG, PNG и WebP изображения.")
            source.load()
            image = source.convert("RGB")
            output = io.BytesIO()
            image.save(output, format="JPEG", quality=82, optimize=True)
            return output.getvalue(), "image/jpeg"
    except (OSError, ValueError) as exc:
        if isinstance(exc, ValueError):
            raise
        raise ValueError("Снимката не може да бъде обработена безопасно.") from exc
