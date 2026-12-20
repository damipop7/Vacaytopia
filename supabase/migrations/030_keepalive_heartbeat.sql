-- Migration: keep-alive heartbeat
-- Run this in Supabase Dashboard -> SQL Editor
--
-- Supabase free-tier projects pause after a period with no database activity.
-- Pinging /auth/v1/health is NOT enough (it never touches Postgres) — the project
-- paused in Nov 2026 despite successful pings every 3 days.
--
-- The "Keep Supabase Alive" GitHub workflow calls keepalive_ping() daily, which
-- performs a real write. The table holds exactly one row (no user data).

CREATE TABLE IF NOT EXISTS public.keepalive (
  id        SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pinged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ping_count BIGINT NOT NULL DEFAULT 0
);

-- RLS on with no policies: nobody can read/write the table directly.
-- Access is only through the SECURITY DEFINER function below.
ALTER TABLE public.keepalive ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.keepalive_ping()
RETURNS TIMESTAMPTZ
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.keepalive (id, pinged_at, ping_count)
  VALUES (1, NOW(), 1)
  ON CONFLICT (id) DO UPDATE
    SET pinged_at = NOW(), ping_count = public.keepalive.ping_count + 1
  RETURNING pinged_at;
$$;

REVOKE ALL ON FUNCTION public.keepalive_ping() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keepalive_ping() TO anon, authenticated;
