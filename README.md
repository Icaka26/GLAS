# ГЛАС (Градският глас за активни сигнали)-DEMO


ГЛАС is a distributed civic-infrastructure reporting prototype for Android and iOS. It is intentionally limited to **non-emergency** utility and municipal issues. It is not an emergency service.

## Distributed architecture

```text
Expo phone app
  ├─ camera/gallery + GPS; stores offline photo drafts in AsyncStorage
  ├─ POST /api/v1/reports/analyze (multipart photo + coordinates)
  │    ├─ OpenStreetMap Nominatim reverse geocoding
  │    ├─ Gemini Vision classification and emergency screening
  │    ├─ deterministic region/category router (unknown contacts fail closed)
  │    └─ short-lived analysis draft + photo digest in Redis (photo is not stored before consent)
  ├─ POST /api/v1/reports/{analysis_id}/chat (photo + question, before consent)
  │    └─ Gemini discussion; no report record or dispatch job is created
  ├─ POST /api/v1/reports (same photo + edited complaint + guest email or signed-in account)
  │    ├─ PostgreSQL/PostGIS report record
  │    └─ Redis dispatch queue
  ├─ POST /api/v1/auth/password (Redis-protected Supabase password login)
  ├─ GET /api/v1/map/reports (privacy-limited rolling 24-hour view)
  └─ GET status with a per-report secret, or account history with Supabase Auth

Redis worker -> SMTP -> selected institution + email confirmation to reporter
```

The API is the trust boundary: the mobile app cannot choose a recipient, emergency results are not persisted or queued, and a report cannot dispatch without a verified route. The optional pre-send chat reviews the same photo and analysis but does not change the stored score or create/send a report. Analysis drafts expire after 24 hours; each chat request must include the same photo digest used for analysis, and chat turns are not persisted by the backend. The submitted photo is checked against the analyzed digest before it is stored. PostGIS stores each report as a geographic point and provides indexed region-boundary geometry for verified boundaries when those are added.

## Project layout

```text
mobile/
  App.tsx
  src/
    components/       # auth sheet, map, and emergency warning
    screens/          # camera, review/route, map, report history
    services/         # API, Supabase, offline drafts, tracking
backend/
  app/
    main.py           # FastAPI REST API
    ai_vision_service.py
    geo_service.py
    geo_router_service.py
    storage_service.py
    email_dispatcher.py
    worker.py
database/schema.sql
docker-compose.yml
```

- `mobile/` — Expo SDK 58, TypeScript, camera/location, bilingual review, password accounts, report map, history, and local drafts.
- `backend/app/` — FastAPI API, Gemini, geocoding, routing, storage, SMTP, and Redis worker.
- `database/schema.sql` — PostGIS report schema and initial routing rows.
- `docker-compose.yml` — local API, worker, PostGIS, and Redis.
- `.env.example`, `backend/.env.example`, `mobile/.env.example` — configuration templates only.

## Run locally

1. Copy `.env.example` to `.env`, choose a unique `POSTGRES_PASSWORD`, and copy `backend/.env.example` to `backend/.env`.
2. Set `GEMINI_API_KEY` in `backend/.env`. Configure SMTP to send reports. For Supabase Auth and Storage, set the backend URL, anon key, service-role key and bucket; keep the service-role key only in the backend environment.
3. Start the backend services: `docker compose up --build`. API docs are at `http://localhost:8000/docs`. The schema is applied when the local Postgres data volume is first created. For Supabase Postgres, apply `database/schema.sql` in the SQL editor and set `DATABASE_URL` to the Supabase connection string in the environment used by the backend.
4. Copy `mobile/.env.example` to `mobile/.env`. Set `EXPO_PUBLIC_API_URL` to the computer's LAN IP (not `localhost`) when testing on a physical phone. Add the Supabase project URL and **anon** key.
5. In Supabase Auth, enable email confirmation. Set the signup confirmation and password recovery email templates to include `{{ .Token }}` so users receive six-digit codes. The backend password-login proxy locks an email after three wrong passwords for 15 minutes and also applies an IP request limit; Redis must be shared by all API instances. Supabase's public anon key can still be used to call Supabase Auth directly, so the proxy lockout is an app-level safeguard, not a provider-wide lock.
6. Create a private Storage bucket matching `SUPABASE_STORAGE_BUCKET` if using Supabase Storage. Set `NOMINATIM_USER_AGENT` to identify the project and provide a real contact address.
7. In `mobile/`, run `npm install`, then `npx expo start --web` to test in a PC browser or `npx expo start` for Expo Go. The browser development build includes a CC0 sample pothole photo for testing without a camera. The photo is only test content: its Kyiv location is never used. The app obtains coordinates from the device GPS, and sample submission is disabled.

The browser sample photo is [A pothole in Dilova Street in Kyiv](https://commons.wikimedia.org/wiki/File:A_pothole_in_Dilova_Street_in_Kyiv.jpg), released under CC0.

For running the Python API outside Compose, use a Python virtual environment and `backend/requirements.txt`; point `DATABASE_URL` and `REDIS_URL` at reachable services.

## Routing and safety coverage

An initial electrical operator assignment is seeded for all 28 oblast names using the supplied operator/service contacts; verify exact license-area boundaries before production use. Koprivshtitsa has the requested electricity, water, and municipality contacts; Sofia City water is also seeded. The rest of the water-company and municipality contact directory is **not fabricated**: it fails closed until an operator email has been checked and added. The database has a `verified` flag and optional PostGIS boundary column to support a reviewed, maintainable directory. Municipality extraction from Nominatim is best effort and should be checked by the reporter.

For municipal-category analyses, the reporter must confirm whether the issue is on a municipal/local road, a republican/national road, or other municipal infrastructure. National-road reports go to Агенция „Пътна инфраструктура“ at `signali@api.bg`, published on the [official suggestions and reports page](https://api.bg/bg/predlozheniya-i-signali/predlozheniya-i-signali.html). The report email includes the device GPS coordinates and a Google Maps link. The map-derived street address is approximate; review the GPS point before sending.

Gemini is instructed to block fire, smoke/explosion, medical trauma, injury crashes, and active crime. AI image screening is fallible; the app visibly says to call 112 for emergencies and presents a native dial action when analysis flags one. Never rely on this app instead of calling 112.

## Current prototype boundaries

- SMTP delivery updates reports to `Dispatched`; delivery failures become `Failed`. `Acknowledged` is a schema state only: operators do not provide a common acknowledgment API, so reliable automated acknowledgment requires an agreed integration.
- Guest tracking is device-local and uses a random report token. Account-submitted reports are linked to the verified Supabase user ID and appear in that account's server-side history; guests provide a per-report email and track reports on that device.
- The public map queries only database reports submitted within the rolling previous 24 hours; it never deletes report records or changes private history. Drafts, sample photos, and seeded demo markers are excluded. Public coordinates are rounded to two decimal places (roughly 1 km), and the map omits email, photos, exact addresses, and complaint text. Every marker is labelled unverified; the app has no human moderation workflow and does not claim that a report is true or false.
- Signup confirmation and password recovery use six-digit Supabase email OTPs. Resending is subject to Supabase's email rate limits; configure custom SMTP for reliable production email.
- Supabase Storage is used when configured; local Compose uses a shared uploads volume. Configure private bucket policies and production retention before deployment.
- Nominatim's public service has usage limits. Identify the app with a real contact in `NOMINATIM_USER_AGENT`, cache responsibly, and do not use it as an unrestricted high-volume production geocoder.
- Free-tier availability and quotas can change. This prototype does not guarantee 24/7 delivery or institutional response.

## Added hardening and distributed features

- The API now enforces 6 MB magic-byte image validation, Pillow re-encoding, EXIF stripping, OpenCV face/license-plate region blurring, structured Gemini schemas, IP/global quotas, security headers, and CRLF-safe email headers.
- The database includes 50-meter spatial duplicate queries, report confirmations, resolved statuses, institutions routing rows, and RLS policies for reports, confirmations, and institutions.
- The Expo app uses the dark ГЛАС civic palette and mascot, internet connectivity/offline queue helpers, Bulgarian speech-recognition input, 112 emergency UI, and AПК PDF export.
