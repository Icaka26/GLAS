-- Local development only: the production schema targets Supabase, where auth.uid()
-- already exists. This stub lets the same schema run on a plain PostGIS container.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$ SELECT NULL::uuid $$;
