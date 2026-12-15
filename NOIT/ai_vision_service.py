import json
import os
from google import genai
from google.genai import types
from fastapi import HTTPException
from models import Diagnosis

SAFETY_RULES = """
You are an infrastructure incident triage assistant. This service is strictly for
NON-EMERGENCY municipal and utility problems; it is not for police, ambulance,
hospital, or fire-department emergencies. If the image shows fire, smoke,
explosion, medical trauma, a vehicle crash with injuries, active crime, or
another immediate threat to life, set emergency=true. In such cases do not
recommend a utility or municipal repair route. Tell the user in Bulgarian or
English (as requested) to call 112 immediately and move to safety if possible.
Do not diagnose injuries, speculate beyond visible evidence, or give risky
repair instructions. A citizen must never approach live wires, fire, traffic,
or hazardous materials. If uncertain whether an immediate threat is present,
prefer emergency=true.

Return ONLY JSON with fields: category (one of electricity, water, road,
streetlight, waste, public_space, other), severity (low, medium, high, critical),
confidence (0..1), explanation (plain-language, requested language), emergency
(boolean), emergency_reason (string or null). Never invent details not visible.
"""

async def analyze_image(image: bytes, mime_type: str, language: str) -> Diagnosis:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="Gemini is not configured. Set GEMINI_API_KEY in the backend environment.")
    client = genai.Client(api_key=api_key)
    language_name = "Bulgarian" if language == "bg" else "English"
    try:
        response = await client.aio.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.0-flash"),
            contents=[
                f"{SAFETY_RULES}\nAnalyze the attached photo. Respond in {language_name}.",
                types.Part.from_bytes(data=image, mime_type=mime_type),
            ],
            config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.1),
        )
        result = json.loads(response.text or "")
        return Diagnosis.model_validate(result)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini vision analysis failed: {exc}") from exc
