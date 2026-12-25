-- 039: per-visitor rate limits and a daily ceiling for the AI edge functions
-- (experience-chat, nl-search, personalize-experience), so nobody can run up
-- the Claude bill by scripting requests.
--
-- Privacy: visitors are identified only by a salted SHA-256 fingerprint made in
-- the edge function (never a raw IP or user id), and rows older than 2 days are
-- deleted. Only the service role (the edge functions) can touch these tables.

CREATE TABLE IF NOT EXISTS public.ai_daily_usage (
  day   date NOT NULL,
  fn    text NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, fn)
);

CREATE TABLE IF NOT EXISTS public.ai_client_usage (
  fn         text NOT NULL,
  client_key text NOT NULL,       -- salted hash, see above
  bucket     timestamptz NOT NULL, -- start of the fixed time window
  calls      integer NOT NULL DEFAULT 0,
  PRIMARY KEY (fn, client_key, bucket)
);
CREATE INDEX IF NOT EXISTS ai_client_usage_bucket_idx ON public.ai_client_usage (bucket);

ALTER TABLE public.ai_daily_usage  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_client_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_daily_usage, public.ai_client_usage FROM anon, authenticated;

-- Counts one call and says whether it may go ahead:
--   'ok' | 'client_limit' (this visitor, this window) | 'daily_cap' (whole site, today)
CREATE OR REPLACE FUNCTION public.take_ai_call(
  p_fn text, p_client text, p_client_limit integer, p_window_minutes integer, p_daily_cap integer
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  win    integer := greatest(p_window_minutes, 1) * 60;
  bkt    timestamptz := to_timestamp(floor(extract(epoch FROM now()) / win) * win);
  c      integer;
  d      integer;
BEGIN
  IF p_fn IS NULL OR p_client IS NULL OR length(p_client) < 16 THEN
    RETURN 'client_limit';
  END IF;

  INSERT INTO ai_client_usage (fn, client_key, bucket, calls)
  VALUES (p_fn, p_client, bkt, 1)
  ON CONFLICT (fn, client_key, bucket) DO UPDATE SET calls = ai_client_usage.calls + 1
  RETURNING calls INTO c;
  IF c > p_client_limit THEN
    RETURN 'client_limit';
  END IF;

  INSERT INTO ai_daily_usage (day, fn, calls)
  VALUES (current_date, p_fn, 1)
  ON CONFLICT (day, fn) DO UPDATE SET calls = ai_daily_usage.calls + 1
  RETURNING calls INTO d;
  IF d > p_daily_cap THEN
    RETURN 'daily_cap';
  END IF;

  -- keep the tables tiny: drop old windows now and then
  IF random() < 0.02 THEN
    DELETE FROM ai_client_usage WHERE bucket < now() - interval '2 days';
    DELETE FROM ai_daily_usage  WHERE day < current_date - 30;
  END IF;

  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.take_ai_call(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_ai_call(text, text, integer, integer, integer) TO service_role;
