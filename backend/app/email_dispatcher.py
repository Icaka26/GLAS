import logging
from email.message import EmailMessage
from typing import Any

import aiosmtplib

from app.config import Settings

logger = logging.getLogger("glas.email")

OFFICIAL_FROM = "ГЛАС Сигнали <signali@glas-bg.org>"

CATEGORY_BG = {
    "electricity": "Електрическа инфраструктура",
    "water": "ВиК инфраструктура",
    "municipal": "Общинска инфраструктура",
    "unknown": "Инфраструктурен проблем",
}


def safe_header(value: str) -> str:
    return str(value).replace("\r", " ").replace("\n", " ").strip()


def safe_text(value: Any) -> str:
    return str(value or "").replace("\r", " ").replace("\n", " ").strip()


def render_official_email(report: dict, institution: dict) -> tuple[str, str]:
    template_type = safe_header(institution.get("template_type") or report.get("email_template_used") or "")
    institution_name = safe_text(institution.get("name") or report.get("institution"))
    category_bg = CATEGORY_BG.get(safe_text(report.get("category")), "Инфраструктурен проблем")
    settlement = safe_text(report.get("settlement") or report.get("municipality"))
    street = safe_text(report.get("street") or report.get("address"))
    short_id = safe_header(str(report.get("id")))[:8]
    latitude = safe_text(report.get("latitude"))
    longitude = safe_text(report.get("longitude"))
    map_url = f"https://maps.google.com/?q={latitude},{longitude}"
    reporter_phone = safe_text(report.get("reporter_phone"))
    reporter_email = safe_text(report.get("reporter_email") or report.get("email"))
    complaint = safe_text(report.get("complaint_bg"))
    risk_note = safe_text(report.get("technical_risk_note_bg") or report.get("explanation_bg"))
    road_ref = safe_text(report.get("road_ref"))
    grid_element = safe_text(
        report.get("grid_element")
        or "въздушен проводник / улична кутия / стълб — според описанието"
    )
    vik_fault_type = safe_text(
        report.get("fault_type")
        or "водопровод / канализация — според описанието"
    )

    if template_type == "VIK":
        subject = f"[АВАРИЯ ВиК] {category_bg} | {settlement}, {street} | Код: #GLAS-{short_id}"
        address = f"ДО ДЕЖУРЕН ДИСПЕТЧЕР / АВАРИЙНА СЛУЖБА НА {institution_name}"
        body = f"""Уважаеми дами и господа,

{address}

Подавам сигнал за авария на ВиК инфраструктура.

Вид на ВиК повредата: {vik_fault_type}
Описание: {complaint}
Техническа оценка на риска: {risk_note}
Точен адрес: {street}, {settlement}
GPS координати: {latitude}, {longitude}
Карта: {map_url}

Към съобщението е приложена GDPR-замъглена снимка.

Подател:
тел. {reporter_phone} | имейл: {reporter_email}

Моля за незабавно преглеждане и уведомяване за предприетите действия.

С уважение,
ГЛАС Сигнали"""

    elif template_type == "ELECTRICITY":
        subject = f"[АВАРИЯ ЕЛЕКТРОМРЕЖА] {category_bg} | {settlement}, {street} | Код: #GLAS-{short_id}"
        address = f"ДО ДЕЖУРЕН ДИСПЕТЧЕР НА {institution_name}"
        body = f"""Уважаеми дами и господа,

{address}

Подавам сигнал за авария на електроразпределителна мрежа.

Вид на повредата: {category_bg}
Елемент на мрежата: {grid_element}
Описание: {complaint}
Оценка на електрическата опасност: {risk_note}
Проверката не потвърждава активен пожар, телесна травма или непосредствена опасност за живот.
Точен адрес: {street}, {settlement}
GPS координати: {latitude}, {longitude}
Карта: {map_url}

Към съобщението е приложена GDPR-замъглена снимка.

Подател:
тел. {reporter_phone} | имейл: {reporter_email}

Моля за незабавно преглеждане и уведомяване за предприетите действия.

С уважение,
ГЛАС Сигнали"""

    elif template_type == "MUNICIPALITY_APK":
        subject = f"[СИГНАЛ ПО ЧЛ. 107 ОТ АПК] {category_bg} | {settlement}, {street} | Код: #GLAS-{short_id}"
        address = f"ДО КМЕТА НА {institution_name} (ЧРЕЗ ДЕЛОВОДСТВОТО)"
        body = f"""Уважаеми дама/господине,

{address}

Настоящият сигнал се подава по реда на чл. 107, ал. 4 от Административнопроцесуалния кодекс (АПК).

Структурирано описание:
{complaint}
Оценка на риска: {risk_note}

Точен адрес: {street}, {settlement}
GPS координати: {latitude}, {longitude}
Карта: {map_url}

Към съобщението е приложена GDPR-замъглена снимка.

Подател:
тел. {reporter_phone} | имейл: {reporter_email}

Моля за регистриране на сигнала и отговор с официален входящ номер.

С уважение,
ГЛАС Сигнали"""

    elif template_type == "ROAD_API":
        subject = f"[СИГНАЛ РЕПУБЛИКАНСКА ПЪТНА МРЕЖА] {category_bg} | {road_ref or 'републикански път'} ({settlement}) | Код: #GLAS-{short_id}"
        address = "ДО ОБЛАСТНО ПЪТНО УПРАВЛЕНИЕ / АГЕНЦИЯ „ПЪТНА ИНФРАСТРУКТУРА“ (АПИ)"
        body = f"""Уважаеми дами и господа,

{address}

Подавам сигнал за проблем на републиканска пътна мрежа.

Републикански път: {road_ref or 'не е установен'}
Вид на сигнала: {category_bg}
Описание: {complaint}
Оценка на риска за движението: {risk_note}

GPS координати: {latitude}, {longitude}
Карта: {map_url}

Към съобщението е приложена GDPR-замъглена снимка.

Подател:
тел. {reporter_phone} | имейл: {reporter_email}

Моля за незабавно преглеждане и уведомяване за предприетите действия.

С уважение,
ГЛАС Сигнали"""

    else:
        raise RuntimeError(f"Unsupported institution template type: {template_type}")

    if report.get("is_test"):
        subject = f"[TEST] {subject}"
    return safe_header(subject), body


async def send_report_email(settings: Settings, report: dict, photo: bytes, mime_type: str) -> None:
    if report.get("infrastructure_domain") == "emergency_112":
        return
    required = (settings.smtp_host, settings.smtp_from_email)
    if not all(required):
        raise RuntimeError("SMTP_HOST and SMTP_FROM_EMAIL must be configured before dispatch.")

    institution = {
        "name": report.get("institution"),
        "template_type": report.get("email_template_used"),
    }
    subject, body = render_official_email(report, institution)
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = safe_header(OFFICIAL_FROM)
    message["To"] = safe_header(report["institution_email"])
    message["Reply-To"] = safe_header(report.get("reporter_email") or report["email"])
    message.set_content(body)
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


async def dispatch_official_email(
    settings: Settings,
    report: dict,
    photo: bytes,
    mime_type: str,
    db: Any = None,
) -> None:
    if report.get("infrastructure_domain") == "emergency_112":
        if db is not None:
            await db.execute(
                "UPDATE reports SET status='Failed', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
        return
    try:
        await send_report_email(settings, report, photo, mime_type)
        if db is not None:
            await db.execute(
                "UPDATE reports SET status='Dispatched', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
    except Exception:
        logger.exception("Official email dispatch failed for report %s.", report["id"])
        if db is not None:
            await db.execute(
                "UPDATE reports SET status='Failed', updated_at=NOW() WHERE id=$1",
                report["id"],
            )


async def send_confirmation_email(settings: Settings, report: dict) -> None:
    if not settings.smtp_host or not settings.smtp_from_email:
        raise RuntimeError("SMTP_HOST and SMTP_FROM_EMAIL must be configured before confirmation.")
    message = EmailMessage()
    message["Subject"] = safe_header(f"Потвърждение за сигнал {str(report['id'])[:8]} — ГЛАС")
    message["From"] = safe_header(OFFICIAL_FROM)
    message["To"] = safe_header(report["email"])
    message.set_content(
        f"""Здравейте,

Сигналът ви е изпратен до {safe_text(report['institution'])}.
Номер на сигнала: {report['id']}
Статус: Dispatched
Местоположение: {safe_text(report['address'])}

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
