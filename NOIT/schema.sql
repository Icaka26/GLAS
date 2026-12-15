CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status TEXT NOT NULL DEFAULT 'dispatched'
        CHECK (status IN ('draft', 'ai_analyzed', 'dispatched', 'acknowledged')),
    category TEXT NOT NULL,
    severity TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    explanation TEXT NOT NULL,
    complaint TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'bg',
    institution TEXT NOT NULL,
    recipient_email TEXT,
    reply_to_email TEXT NOT NULL,
    address JSONB NOT NULL DEFAULT '{}'::jsonb,
    photo_path TEXT NOT NULL,
    geom GEOMETRY(POINT, 4326) NOT NULL,
    emergency BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS reports_geom_gix ON reports USING GIST (geom);
CREATE INDEX IF NOT EXISTS reports_created_at_idx ON reports (created_at DESC);
CREATE INDEX IF NOT EXISTS reports_reply_to_idx ON reports (reply_to_email);

CREATE TABLE IF NOT EXISTS report_status_events (
    id BIGSERIAL PRIMARY KEY,
    report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('draft', 'ai_analyzed', 'dispatched', 'acknowledged')),
    detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS utility_regions (
    id BIGSERIAL PRIMARY KEY,
    service_type TEXT NOT NULL CHECK (service_type IN ('electricity', 'water')),
    oblast TEXT NOT NULL,
    provider TEXT NOT NULL,
    contact_email TEXT,
    UNIQUE (service_type, oblast)
);

INSERT INTO utility_regions (service_type, oblast, provider, contact_email) VALUES
('electricity','Благоевград','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Видин','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Враца','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Кюстендил','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Ловеч','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Монтана','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Перник','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Плевен','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','София-град','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','София-област','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Копривщица','ЕРМ Запад (Електрохолд)','averii@ermzapad.bg'),
('electricity','Варна','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Велико Търново','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Габрово','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Добрич','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Разград','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Русе','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Силистра','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Търговище','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Шумен','ЕНЕРГО-ПРО Мрежи','service@energo-pro.bg'),
('electricity','Бургас','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Кърджали','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Пазарджик','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Пловдив','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Сливен','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Смолян','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Стара Загора','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Хасково','ЕВН България Електроразпределение','info@evn.bg'),
('electricity','Ямбол','ЕВН България Електроразпределение','info@evn.bg')
ON CONFLICT (service_type, oblast) DO UPDATE
SET provider = EXCLUDED.provider, contact_email = EXCLUDED.contact_email;
