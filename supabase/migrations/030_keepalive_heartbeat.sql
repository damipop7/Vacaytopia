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

-- Throttled: the anon key is public, so anyone can call this. It writes at most
-- once per hour; every other call is a cheap read that returns the last
-- heartbeat. A spammer therefore can't generate sustained writes or lock
-- contention, and the daily workflow still gets its write.
CREATE OR REPLACE FUNCTION public.keepalive_ping()
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  last_ping TIMESTAMPTZ;
BEGIN
  SELECT pinged_at INTO last_ping FROM public.keepalive WHERE id = 1;

  IF last_ping IS NOT NULL AND last_ping > NOW() - INTERVAL '1 hour' THEN
    RETURN last_ping;
  END IF;

  INSERT INTO public.keepalive (id, pinged_at, ping_count)
  VALUES (1, NOW(), 1)
  ON CONFLICT (id) DO UPDATE
    SET pinged_at = NOW(), ping_count = public.keepalive.ping_count + 1
    WHERE public.keepalive.pinged_at <= NOW() - INTERVAL '1 hour'
  RETURNING pinged_at INTO last_ping;

  -- A concurrent caller won the race: return the row it wrote.
  IF last_ping IS NULL THEN
    SELECT pinged_at INTO last_ping FROM public.keepalive WHERE id = 1;
  END IF;

  RETURN last_ping;
END;
$$;

REVOKE ALL ON FUNCTION public.keepalive_ping() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keepalive_ping() TO anon, authenticated;
