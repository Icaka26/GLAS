import asyncio
import base64
import json
import re

import httpx
from fastapi import HTTPException

from app.config import Settings
from app.models import Category, Severity

SAFETY_INSTRUCTIONS = """
You analyze photos for a Bulgarian civic infrastructure reporting service.
This service is strictly NON-EMERGENCY. Never route emergency situations as utility reports.
If you see fire, smoke, explosion, medical trauma, a vehicle crash with injuries, an active crime,
or another immediate threat to life, set emergency=true. The user must be told to call 112.
Do not claim certainty from an image. If no infrastructure fault is visible, use category unknown
and low confidence. Do not infer identity, diagnose people, or describe graphic details.
The photo may be an example or may have been taken elsewhere. Never infer the report location or road
ownership from the photo; use only the separately supplied GPS coordinates and geocoded address.
Assess whether the image itself shows obvious signs of manipulation or might be unrelated to the reported
issue/location. This is only an uncertain visual screening, not forensic authentication: never claim that
an image is proven real or fake. If evidence is insufficient, use uncertain. Return photo_assessment
(no_obvious_issue|possible_manipulation|possible_location_mismatch|uncertain) and a short Bulgarian note.
Return only a JSON object with keys category (electricity|water|municipal|unknown),
severity (low|medium|high|critical|unknown), confidence (0..1), emergency (boolean),
emergency_reason, explanation_bg, explanation_en, complaint_bg, photo_assessment, photo_assessment_note_bg.
Also return infrastructure_domain (electricity|water_sewage|municipal_street|national_road|emergency_112)
and technical_risk_note_bg: a concise domain-specific Bulgarian technical assessment.
For water/sewage, assess water loss, flooding or icing. For electricity, assess ground contact,
sparking or exposed conductors and confirm no active fire/injury. For streets and national roads,
assess traffic or pedestrian hazard. If the image shows an immediate threat, use emergency_112.
Keep explanations plain-language and factual. Complaint is a concise formal Bulgarian report.
"""


async def analyze_image(settings: Settings, image: bytes, mime_type: str, location: dict) -> dict:
    if not settings.gemini_api_key:
        raise HTTPException(status_code=503, detail="Gemini Vision is not configured. Add GEMINI_API_KEY on the backend.")
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent"
        f"?key={settings.gemini_api_key}"
    )
    prompt = (
        f"{SAFETY_INSTRUCTIONS}\nCoordinates: latitude={location['latitude']}, "
        f"longitude={location['longitude']}. Address context: {location.get('address', '')}"
    )
    payload = {
        "contents": [{
            "parts": [
                {"text": prompt},
                {"inline_data": {"mime_type": mime_type, "data": base64.b64encode(image).decode("ascii")}},
            ]
        }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1,
            "responseSchema": {
                "type": "object",
                "required": ["category", "severity", "confidence", "emergency", "emergency_reason", "explanation_bg", "explanation_en", "complaint_bg", "photo_assessment", "photo_assessment_note_bg", "infrastructure_domain", "technical_risk_note_bg"],
                "properties": {
                    "category": {"type": "string", "enum": ["electricity", "water", "municipal", "unknown"]},
                    "severity": {"type": "string", "enum": ["low", "medium", "high", "critical", "unknown"]},
                    "confidence": {"type": "number", "minimum": 0, "maximum": 1},
                    "emergency": {"type": "boolean"},
                    "emergency_reason": {"type": "string"},
                    "explanation_bg": {"type": "string"},
                    "explanation_en": {"type": "string"},
                    "complaint_bg": {"type": "string"},
                    "photo_assessment": {"type": "string", "enum": ["no_obvious_issue", "possible_manipulation", "possible_location_mismatch", "uncertain"]},
                    "photo_assessment_note_bg": {"type": "string"},
                    "infrastructure_domain": {
                        "type": "string",
                        "enum": ["electricity", "water_sewage", "municipal_street", "national_road", "emergency_112"],
                    },
                    "technical_risk_note_bg": {"type": "string"},
                },
            },
        },
    }
    retryable = {429, 500, 502, 503, 504}
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            for attempt in range(3):
                response = await client.post(endpoint, json=payload)
                if response.status_code not in retryable or attempt == 2:
                    response.raise_for_status()
                    break
                await asyncio.sleep(0.8 * (attempt + 1))
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Gemini Vision rejected the request ({exc.response.status_code}).") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Gemini Vision is temporarily unreachable.") from exc
    try:
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        result = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip()))
        if result["category"] not in ("electricity", "water", "municipal", "unknown"):
            raise ValueError("Invalid category")
        if result["severity"] not in ("low", "medium", "high", "critical", "unknown"):
            raise ValueError("Invalid severity")
        result["confidence"] = max(0.0, min(1.0, float(result["confidence"])))
        if not isinstance(result["emergency"], bool):
            raise ValueError("Invalid emergency flag")
        for field in ("explanation_bg", "explanation_en", "complaint_bg"):
            if not isinstance(result[field], str) or not result[field].strip():
                raise ValueError(f"Missing {field}")
        if result["photo_assessment"] not in (
            "no_obvious_issue", "possible_manipulation", "possible_location_mismatch", "uncertain"
        ):
            raise ValueError("Invalid photo assessment")
        if not isinstance(result["photo_assessment_note_bg"], str) or not result["photo_assessment_note_bg"].strip():
            raise ValueError("Missing photo assessment note")
        if result["infrastructure_domain"] not in (
            "electricity", "water_sewage", "municipal_street", "national_road", "emergency_112"
        ):
            raise ValueError("Invalid infrastructure domain")
        if not isinstance(result["technical_risk_note_bg"], str) or not result["technical_risk_note_bg"].strip():
            raise ValueError("Missing technical risk note")
        if result["infrastructure_domain"] == "emergency_112":
            result["emergency"] = True
        return result
    except (KeyError, IndexError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=502, detail="Gemini Vision returned an invalid analysis response.") from exc
