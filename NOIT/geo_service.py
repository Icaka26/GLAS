import asyncio
import os
import time
import httpx
from fastapi import HTTPException
from models import Address

_nominatim_lock = asyncio.Lock()
_last_nominatim_call = 0.0

async def reverse_geocode(latitude: float, longitude: float) -> Address:
    global _last_nominatim_call
    headers = {"User-Agent": os.getenv("NOMINATIM_USER_AGENT", "SignalBG/1.0 (contact: configure-user-agent@example.com)")}
    params = {"format": "jsonv2", "lat": latitude, "lon": longitude, "zoom": 18, "addressdetails": 1}
    try:
        async with _nominatim_lock:
            wait = 1.0 - (time.monotonic() - _last_nominatim_call)
            if wait > 0:
                await asyncio.sleep(wait)
            _last_nominatim_call = time.monotonic()
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get("https://nominatim.openstreetmap.org/reverse", params=params, headers=headers)
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"OpenStreetMap reverse geocoding failed: {exc}") from exc
    parts = payload.get("address", {})
    return Address(
        municipality=parts.get("municipality") or parts.get("city_district") or parts.get("county"),
        settlement=parts.get("city") or parts.get("town") or parts.get("village") or parts.get("hamlet"),
        street=" ".join(filter(None, [parts.get("road"), parts.get("house_number")])),
        oblast=parts.get("state") or parts.get("county"),
        display_name=payload.get("display_name"),
    )
