CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    reporter_phone TEXT NOT NULL DEFAULT '',
    reporter_email TEXT NOT NULL DEFAULT '',
    submitter_id UUID,
    category TEXT NOT NULL,
    severity TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    explanation_bg TEXT NOT NULL,
    explanation_en TEXT NOT NULL,
    complaint_bg TEXT NOT NULL,
    institution TEXT NOT NULL,
    institution_email TEXT NOT NULL,
    intended_institution_email TEXT,
    is_test BOOLEAN NOT NULL DEFAULT FALSE,
    municipality TEXT NOT NULL,
    settlement TEXT NOT NULL,
    street TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    image_path TEXT NOT NULL,
    access_token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'AI Analyzed'
        CHECK (status IN ('Draft', 'AI Analyzed', 'Dispatched', 'Acknowledged', 'Failed')),
    emergency_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    infrastructure_domain TEXT
        CHECK (infrastructure_domain IN ('electricity', 'water_sewage', 'municipal_street', 'national_road', 'emergency_112')),
    technical_risk_note_bg TEXT NOT NULL DEFAULT '',
    road_ref TEXT NOT NULL DEFAULT '',
    email_template_used TEXT,
    sms_status TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS submitter_id UUID;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS intended_institution_email TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_email TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS infrastructure_domain TEXT
    CHECK (infrastructure_domain IN ('electricity', 'water_sewage', 'municipal_street', 'national_road', 'emergency_112'));
ALTER TABLE reports ADD COLUMN IF NOT EXISTS technical_risk_note_bg TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS road_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS email_template_used TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS sms_status TEXT;
CREATE INDEX IF NOT EXISTS reports_location_gix ON reports USING GIST (location);
CREATE INDEX IF NOT EXISTS reports_email_created_idx ON reports (email, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_submitter_created_idx ON reports (submitter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_created_at_idx ON reports (created_at DESC);

CREATE TABLE IF NOT EXISTS utility_regions (
    id BIGSERIAL PRIMARY KEY,
    utility_type TEXT NOT NULL CHECK (utility_type IN ('electricity', 'water', 'municipality')),
    region TEXT NOT NULL,
    institution TEXT NOT NULL,
    reporting_email TEXT NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    region_boundary GEOMETRY(MultiPolygon, 4326),
    UNIQUE (utility_type, region)
);

CREATE INDEX IF NOT EXISTS utility_regions_boundary_gix ON utility_regions USING GIST (region_boundary);

INSERT INTO utility_regions (utility_type, region, institution, reporting_email, verified)
VALUES
    ('electricity', 'София-град', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'София', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Софийска област', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Перник', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Кюстендил', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Благоевград', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Видин', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Враца', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Монтана', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Плевен', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Ловеч', 'ЕРМ Запад (Електрохолд)', 'averii@ermzapad.bg', TRUE),
    ('electricity', 'Пловдив', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Пазарджик', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Смолян', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Кърджали', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Хасково', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Стара Загора', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Бургас', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Ямбол', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Сливен', 'ЕВН България Електроразпределение', 'info@evn.bg', TRUE),
    ('electricity', 'Варна', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Добрич', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Шумен', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Търговище', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Русе', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Разград', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Силистра', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Велико Търново', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('electricity', 'Габрово', 'ЕНЕРГО-ПРО Мрежи', 'service@energo-pro.bg', TRUE),
    ('water', 'Софийска област', 'ВиК София област', 'office@viksofia.com', TRUE),
    ('water', 'София-град', 'Софийска вода', 'customerservice@sofiyskavoda.bg', TRUE),
    ('municipality', 'Копривщица', 'Община Копривщица', 'obshtina@koprivshtitsa-bg.com', TRUE)
ON CONFLICT (utility_type, region) DO NOTHING;

ALTER TABLE reports ADD COLUMN IF NOT EXISTS confirmation_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE reports ADD CONSTRAINT reports_status_check
CHECK (status IN ('Draft', 'AI Analyzed', 'Dispatched', 'Acknowledged', 'Resolved', 'Failed', 'Test Delivered'));

CREATE TABLE IF NOT EXISTS institutions (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL CHECK (category IN ('electricity', 'water', 'municipality', 'national_road')),
    region TEXT,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    template_type TEXT NOT NULL CHECK (template_type IN ('VIK', 'ELECTRICITY', 'MUNICIPALITY_APK', 'ROAD_API')),
    duty_phone TEXT CHECK (duty_phone ~ '^\+359[0-9]{8,9}$')
);

ALTER TABLE institutions ADD COLUMN IF NOT EXISTS template_type TEXT;
ALTER TABLE institutions ADD COLUMN IF NOT EXISTS duty_phone TEXT;
ALTER TABLE institutions DROP CONSTRAINT IF EXISTS institutions_template_type_check;
ALTER TABLE institutions ADD CONSTRAINT institutions_template_type_check
    CHECK (template_type IN ('VIK', 'ELECTRICITY', 'MUNICIPALITY_APK', 'ROAD_API'));
ALTER TABLE institutions DROP CONSTRAINT IF EXISTS institutions_duty_phone_check;
ALTER TABLE institutions ADD CONSTRAINT institutions_duty_phone_check
    CHECK (duty_phone IS NULL OR duty_phone ~ '^\+359[0-9]{8,9}$');

INSERT INTO institutions (name, email, category, region, verified, template_type, duty_phone)
SELECT DISTINCT ON (reporting_email)
    institution,
    reporting_email,
    utility_type,
    region,
    verified,
    CASE
        WHEN utility_type = 'water' THEN 'VIK'
        WHEN utility_type = 'electricity' THEN 'ELECTRICITY'
        WHEN utility_type = 'municipality' THEN 'MUNICIPALITY_APK'
        ELSE 'ROAD_API'
    END,
    NULL
FROM utility_regions
WHERE reporting_email <> ''
ORDER BY reporting_email, verified DESC, region
ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    region = EXCLUDED.region,
    verified = EXCLUDED.verified,
    template_type = EXCLUDED.template_type,
    duty_phone = COALESCE(institutions.duty_phone, EXCLUDED.duty_phone);

INSERT INTO institutions (name, email, category, region, verified, template_type, duty_phone)
VALUES
    ('Агенция „Пътна инфраструктура“ / Областно пътно управление', 'signali@api.bg',
     'national_road', NULL, TRUE, 'ROAD_API', NULL)
ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    verified = EXCLUDED.verified,
    template_type = EXCLUDED.template_type,
    duty_phone = COALESCE(institutions.duty_phone, EXCLUDED.duty_phone);

UPDATE institutions
SET template_type = CASE
    WHEN category = 'water' THEN 'VIK'
    WHEN category = 'electricity' THEN 'ELECTRICITY'
    WHEN category = 'municipality' THEN 'MUNICIPALITY_APK'
    WHEN category = 'national_road' THEN 'ROAD_API'
END
WHERE template_type IS NULL;

ALTER TABLE institutions ALTER COLUMN template_type SET NOT NULL;

CREATE TABLE IF NOT EXISTS report_confirmations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    device_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (report_id, device_hash)
);

CREATE OR REPLACE FUNCTION increment_report_confirmation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE reports
    SET confirmation_count = confirmation_count + 1,
        updated_at = NOW()
    WHERE id = NEW.report_id;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS report_confirmation_increment ON report_confirmations;
CREATE TRIGGER report_confirmation_increment
AFTER INSERT ON report_confirmations
FOR EACH ROW EXECUTE FUNCTION increment_report_confirmation();

ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reports_public_map_read ON reports;
DROP POLICY IF EXISTS reports_owner_read ON reports;
CREATE POLICY reports_owner_read ON reports
FOR SELECT USING (submitter_id = auth.uid());

DROP POLICY IF EXISTS reports_owner_insert ON reports;

DROP POLICY IF EXISTS reports_owner_update ON reports;
CREATE POLICY reports_owner_update ON reports
FOR UPDATE USING (submitter_id = auth.uid() AND status = 'Draft')
WITH CHECK (submitter_id = auth.uid() AND status = 'Draft');

DROP POLICY IF EXISTS reports_owner_delete ON reports;
CREATE POLICY reports_owner_delete ON reports
FOR DELETE USING (submitter_id = auth.uid() AND status = 'Draft');

DROP POLICY IF EXISTS institutions_verified_read ON institutions;
CREATE POLICY institutions_verified_read ON institutions
FOR SELECT USING (verified = TRUE);

DROP POLICY IF EXISTS confirmations_public_insert ON report_confirmations;
DROP POLICY IF EXISTS confirmations_public_read ON report_confirmations;
