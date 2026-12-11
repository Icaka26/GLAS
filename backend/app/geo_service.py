import httpx
from fastapi import HTTPException

from app.config import Settings
from app.models import LocationDetails


async def reverse_geocode(settings: Settings, latitude: float, longitude: float) -> LocationDetails:
    headers = {
        "User-Agent": settings.nominatim_user_agent,
        "Accept-Language": "bg,en",
    }
    params = {"format": "jsonv2", "lat": latitude, "lon": longitude, "zoom": 18, "addressdetails": 1}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get("https://nominatim.openstreetmap.org/reverse", params=params, headers=headers)
            response.raise_for_status()
        response_json = response.json()
        address = response_json.get("address", {})
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="OpenStreetMap reverse geocoding is temporarily unavailable.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="OpenStreetMap returned an invalid address response.") from exc

    municipality = (
        address.get("municipality") or address.get("city") or address.get("town")
        or address.get("county") or "Неизвестна община"
    )
    settlement = address.get("city") or address.get("town") or address.get("village") or address.get("hamlet") or municipality
    street = address.get("road", "")
    region = address.get("state") or address.get("county") or ""
    parts = [part for part in (street, address.get("house_number"), settlement, region) if part]
    extratags = response_json.get("extratags") or {}
    namedetails = response_json.get("namedetails") or {}
    road_ref = str(
        extratags.get("ref") or namedetails.get("ref") or response_json.get("ref") or ""
    ).strip()
    return LocationDetails(
        municipality=municipality,
        settlement=settlement,
        street=street,
        address=", ".join(parts) or "Адресът не е установен",
        region=region,
        country_code=address.get("country_code", "").lower(),
        road_ref=road_ref,
    )
