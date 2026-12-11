import logging
import re
from typing import Any

import httpx

from app.config import Settings

logger = logging.getLogger("glas.sms")

DUTY_PHONE_PATTERN = re.compile(r"^\+359[0-9]{8,9}$")


def _compact(value: str, limit: int = 150) -> str:
    normalized = " ".join(str(value or "").replace("\r", " ").replace("\n", " ").split())
    return normalized[:limit]


async def auto_send_sms(
    settings: Settings,
    report: dict,
    institution: dict,
    db: Any = None,
) -> None:
    report_id = str(report["id"])
    if report.get("infrastructure_domain") == "emergency_112":
        if db is not None:
            await db.execute(
                "UPDATE reports SET sms_status='Blocked', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
        return
    if report.get("is_test"):
        if db is not None:
            await db.execute(
                "UPDATE reports SET sms_status='Not Applicable', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
        return

    duty_phone = str(institution.get("duty_phone") or "")
    if not DUTY_PHONE_PATTERN.fullmatch(duty_phone):
        logger.error("No verified duty phone is available for report %s.", report_id)
        if db is not None:
            await db.execute(
                "UPDATE reports SET sms_status='No Duty Phone', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
        return
    if not settings.sms_api_url:
        logger.error("SMS_API_URL is not configured for report %s.", report_id)
        if db is not None:
            await db.execute(
                "UPDATE reports SET sms_status='Not Configured', updated_at=NOW() WHERE id=$1",
                report["id"],
            )
        return

    template_type = str(institution.get("template_type") or report.get("email_template_used") or "")
    institution_name = str(institution.get("name") or report.get("institution") or "")
    latitude = str(report.get("latitude"))
    longitude = str(report.get("longitude"))
    map_url = f"https://maps.google.com/?q={latitude},{longitude}"
    description = _compact(report.get("complaint_bg") or report.get("technical_risk_note_bg"))
    reporter_phone = str(report.get("reporter_phone") or "")
    reporter_email = str(report.get("reporter_email") or report.get("email") or "")
    message = (
        f"[GLAS:{template_type}] #{report_id[:8]} · {institution_name} · "
        f"{description} · {map_url} · Подадено от: тел. {reporter_phone} | имейл: {reporter_email}"
    )
    payload = {
        "to": duty_phone,
        "from": settings.sms_sender,
        "message": message,
    }
    headers = {"Authorization": f"Bearer {settings.sms_api_token}"} if settings.sms_api_token else {}

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(settings.sms_api_url, json=payload, headers=headers)
            response.raise_for_status()
        status = "Sent"
    except httpx.HTTPError:
        logger.exception("Auto-SMS failed for report %s.", report_id)
        status = "Failed"

    if db is not None:
        await db.execute(
            "UPDATE reports SET sms_status=$2, updated_at=NOW() WHERE id=$1",
            report["id"],
            status,
        )
