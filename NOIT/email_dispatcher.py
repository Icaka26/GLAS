import os
import smtplib
import asyncio
import asyncpg
from email.message import EmailMessage
from storage_service import download_photo

PHOTO_TYPES = {
    "image/jpeg": ("jpeg", "jpg"),
    "image/png": ("png", "png"),
    "image/webp": ("webp", "webp"),
}

def _photo_attachment_details(mime_type: str) -> tuple[str, str]:
    try:
        return PHOTO_TYPES[mime_type]
    except KeyError as exc:
        raise ValueError(f"Unsupported report photo type: {mime_type}") from exc

async def _mark_dispatched(report_id: str) -> None:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is required to record email dispatch status")
    connection = await asyncpg.connect(database_url)
    try:
        async with connection.transaction():
            await connection.execute(
                "UPDATE reports SET status='dispatched', updated_at=NOW() WHERE id=$1::uuid",
                report_id,
            )
            await connection.execute(
                "INSERT INTO report_status_events (report_id, status, detail) VALUES ($1::uuid, 'dispatched', 'Official email accepted by SMTP')",
                report_id,
            )
    finally:
        await connection.close()

def dispatch_email(report: dict, photo_path: str, photo_mime: str) -> None:
    required = ("SMTP_HOST", "SMTP_FROM_EMAIL")
    missing = [key for key in required if not os.getenv(key)]
    if missing:
        raise RuntimeError(f"Email delivery is not configured: missing {', '.join(missing)}")
    recipient = report.get("recipient_email")
    if not recipient:
        raise RuntimeError("No verified recipient address is available for this municipality/operator.")

    subtype, extension = _photo_attachment_details(photo_mime)
    image = asyncio.run(download_photo(photo_path))
    message = EmailMessage()
    message["Subject"] = f"Сигнал за инфраструктурен проблем — {report['institution']}"
    message["From"] = os.environ["SMTP_FROM_EMAIL"]
    message["To"] = recipient
    message["Reply-To"] = report["reply_to_email"]
    address = report.get("address", {})
    message.set_content(
        f"{report['complaint']}\n\n"
        f"Категория: {report['category']} | Сериозност: {report['severity']}\n"
        f"Адрес: {address.get('display_name') or 'не е установен'}\n"
        f"Координати: {report['latitude']}, {report['longitude']}\n"
        f"Карта: https://maps.google.com/?q={report['latitude']},{report['longitude']}\n"
        f"AI описание: {report['explanation']}\n"
        f"Подател за обратна връзка: {report['reply_to_email']}\n"
    )
    message.add_attachment(image, maintype="image", subtype=subtype, filename=f"signalbg-report.{extension}")
    port = int(os.getenv("SMTP_PORT", "587"))
    with smtplib.SMTP(os.environ["SMTP_HOST"], port, timeout=30) as smtp:
        smtp.starttls()
        if os.getenv("SMTP_USERNAME"):
            smtp.login(os.environ["SMTP_USERNAME"], os.getenv("SMTP_PASSWORD", ""))
        smtp.send_message(message)
        confirmation = EmailMessage()
        confirmation["Subject"] = f"Потвърждение за сигнал {report['id']} — СигналБГ"
        confirmation["From"] = os.environ["SMTP_FROM_EMAIL"]
        confirmation["To"] = report["reply_to_email"]
        confirmation.set_content(
            "Получихме сигнала Ви и го изпратихме до "
            f"{report['institution']} ({recipient}).\n\n"
            f"Номер на сигнала: {report['id']}\n"
            f"Карта: https://maps.google.com/?q={report['latitude']},{report['longitude']}\n"
            "Текущ статус: изпратен до институцията."
        )
        smtp.send_message(confirmation)
    asyncio.run(_mark_dispatched(report["id"]))
