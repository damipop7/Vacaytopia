-- ── 044: experience_visits — places a user marked "Been here" ───────────────
-- The For You feed's "Been here" button (and the "Loved it / Not for me"
-- follow-up) saves a row here so the feed can stop showing places you've been
-- and lean toward ones like the places you loved, on every device.
--   * only what the user taps: never location tracking
--   * each user reads and changes only their own rows (RLS)
--   * deleted with the account (cascade from auth.users), included in
--     Profile → Account → Download my data (src/lib/accountData.js)
-- Safe to re-run. Apply: Supabase Dashboard → SQL Editor.

CREATE TABLE IF NOT EXISTS public.experience_visits (
  user_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  experience_id uuid        NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  loved         boolean,                 -- true = loved it, false = not for me, null = no answer
  visited_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, experience_id)
);

ALTER TABLE public.experience_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "visits: read own"   ON public.experience_visits;
DROP POLICY IF EXISTS "visits: insert own" ON public.experience_visits;
DROP POLICY IF EXISTS "visits: update own" ON public.experience_visits;
DROP POLICY IF EXISTS "visits: delete own" ON public.experience_visits;

CREATE POLICY "visits: read own"   ON public.experience_visits FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "visits: insert own" ON public.experience_visits FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "visits: update own" ON public.experience_visits FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "visits: delete own" ON public.experience_visits FOR DELETE TO authenticated USING (user_id = auth.uid());

REVOKE ALL ON public.experience_visits FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.experience_visits TO authenticated;

-- Check: should return 4 rows.
-- select policyname from pg_policies where tablename = 'experience_visits';
