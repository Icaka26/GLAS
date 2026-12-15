import base64
import hashlib
import hmac
import json
import os
import time
from fastapi import HTTPException
from models import Address, Diagnosis

TOKEN_LIFETIME_SECONDS = 30 * 60

def _secret() -> bytes:
    value = os.getenv("REPORT_SIGNING_SECRET", "")
    if len(value) < 32:
        raise HTTPException(status_code=503, detail="Set REPORT_SIGNING_SECRET to a random value of at least 32 characters.")
    return value.encode("utf-8")

def _encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")

def _canonical(value: dict) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")

def issue_analysis_token(
    image: bytes,
    latitude: float,
    longitude: float,
    diagnosis: Diagnosis,
    address: Address,
) -> str:
    claims = {
        "image_sha256": hashlib.sha256(image).hexdigest(),
        "latitude": latitude,
        "longitude": longitude,
        "diagnosis": diagnosis.model_dump(mode="json"),
        "address": address.model_dump(mode="json"),
        "expires_at": int(time.time()) + TOKEN_LIFETIME_SECONDS,
    }
    encoded = _encode(_canonical(claims))
    signature = hmac.new(_secret(), encoded.encode("ascii"), hashlib.sha256).digest()
    return f"{encoded}.{_encode(signature)}"

def verify_analysis_token(
    token: str,
    image: bytes,
    latitude: float,
    longitude: float,
    diagnosis: Diagnosis,
    address: Address,
) -> None:
    try:
        encoded, supplied_signature = token.split(".", 1)
        expected_signature = _encode(hmac.new(_secret(), encoded.encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(supplied_signature, expected_signature):
            raise ValueError("invalid signature")
        claims = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
        if claims["expires_at"] < int(time.time()):
            raise ValueError("expired token")
        if claims["image_sha256"] != hashlib.sha256(image).hexdigest():
            raise ValueError("photo does not match the analyzed photo")
        if claims["latitude"] != latitude or claims["longitude"] != longitude:
            raise ValueError("coordinates do not match")
        if claims["diagnosis"] != diagnosis.model_dump(mode="json") or claims["address"] != address.model_dump(mode="json"):
            raise ValueError("diagnosis or address was modified")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=409, detail=f"Analysis is invalid or expired; analyze the photo again. ({exc})") from exc
