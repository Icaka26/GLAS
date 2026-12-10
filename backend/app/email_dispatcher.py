from email.message import EmailMessage

import aiosmtplib

from app.config import Settings


def safe_header(value: str) -> str:
    return str(value).replace("\r", " ").replace("\n", " ").strip()


async def send_report_email(settings: Settings, report: dict, photo: bytes, mime_type: str) -> None:
    required = (settings.smtp_host, settings.smtp_from_email)
    if not all(required):
        raise RuntimeError("SMTP_HOST and SMTP_FROM_EMAIL must be configured before dispatch.")

    message = EmailMessage()
    subject = f"[TEST] ГЛАС: {report['category']} — {report['municipality']}" if report["is_test"] else f"Сигнал за {report['category']} — {report['municipality']}"
    message["Subject"] = safe_header(subject)
    message["From"] = safe_header(settings.smtp_from_email)
    message["To"] = safe_header(report["institution_email"])
    message["Reply-To"] = safe_header(report["email"])
    if report["is_test"]:
        message.set_content(
            f"""ТЕСТОВО СЪОБЩЕНИЕ — НЕ Е ИЗПРАТЕНО ДО ИНСТИТУЦИЯ.

Категория: {report['category']}
Предвиден маршрут: {report['institution']}
Предвиден адресат: {report.get('intended_institution_email') or 'няма потвърден маршрут'}
Местоположение за тест: {report['address']}
Координати: {report['latitude']}, {report['longitude']}
Описание за тест: {report['complaint_bg']}

Снимката е приложена само за проверка на тестовия поток.
"""
        )
    else:
        message.set_content(
        f"""Уважаеми дами и господа,

Изпращам сигнал за установен проблем с публична инфраструктура.

Категория: {report['category']}
Тежест: {report['severity']}
Местоположение: {report['address']}
Координати: {report['latitude']}, {report['longitude']}
Карта: https://maps.google.com/?q={report['latitude']},{report['longitude']}

Описание:
{report['complaint_bg']}

Снимката е приложена към съобщението.
"""
        )
    subtype = "png" if mime_type == "image/png" else "jpeg"
    message.add_attachment(photo, maintype="image", subtype=subtype, filename=f"signal-{report['id']}.{subtype}")

    await aiosmtplib.send(
        message,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_username or None,
        password=settings.smtp_password or None,
        start_tls=settings.smtp_use_tls,
    )


async def send_confirmation_email(settings: Settings, report: dict) -> None:
    if not settings.smtp_host or not settings.smtp_from_email:
        raise RuntimeError("SMTP_HOST and SMTP_FROM_EMAIL must be configured before confirmation.")
    message = EmailMessage()
    message["Subject"] = safe_header(f"Потвърждение за сигнал {str(report['id'])[:8]} — ГЛАС")
    message["From"] = safe_header(settings.smtp_from_email)
    message["To"] = safe_header(report["email"])
    message.set_content(
        f"""Здравейте,

Сигналът ви е изпратен до {report['institution']}.
Номер на сигнала: {report['id']}
Статус: Dispatched
Местоположение: {report['address']}

Можете да проследите статуса му в ГЛАС на устройството, от което го подадохте.
"""
    )
    await aiosmtplib.send(
        message,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_username or None,
        password=settings.smtp_password or None,
        start_tls=settings.smtp_use_tls,
    )
