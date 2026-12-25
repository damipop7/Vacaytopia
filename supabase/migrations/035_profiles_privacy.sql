-- 035: stop exposing every user's email (and profile) to the public.
--
-- profiles had `for select using (true)`, so anyone holding the public anon key
-- (it ships in the site's JavaScript) could read every row, including email,
-- bio, home_city and role. Now:
--   * a user can read their own profile; admins can read all profiles
--   * reviewer names on experience pages come from public.review_authors,
--     which exposes only first_name, last_name and avatar_url, and only for
--     people who have written a review
--
-- Policies elsewhere that check `exists (select 1 from profiles where id =
-- auth.uid() and role = 'admin')` keep working: they read the caller's own row.
--
-- Apply in Supabase Dashboard → SQL Editor (or `supabase db push`).

-- Same definition as migration 034; repeated so this file can be applied first.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ── Row access ────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
  ON public.profiles
  FOR SELECT
  USING (public.is_admin());

-- ── Public reviewer names ─────────────────────────────────────────────────────
-- Owned by postgres and not security_invoker, so it reads past the policies
-- above, but it only returns these three name/photo columns, only for authors.
DROP VIEW IF EXISTS public.review_authors;
CREATE VIEW public.review_authors
WITH (security_invoker = false) AS
  SELECT p.id, p.first_name, p.last_name, p.avatar_url
  FROM public.profiles p
  WHERE EXISTS (SELECT 1 FROM public.reviews r WHERE r.user_id = p.id);

REVOKE ALL ON public.review_authors FROM PUBLIC;
GRANT SELECT ON public.review_authors TO anon, authenticated;
