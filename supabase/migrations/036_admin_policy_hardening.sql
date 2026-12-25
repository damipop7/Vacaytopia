-- 036: close two gaps found when applying 034/035 to the live database.
--
-- 1. A dashboard-added policy "Admins can update all profiles" treated anyone
--    whose JWT user_metadata.role = 'admin' as an admin. user_metadata is
--    editable by the user themselves (supabase.auth.updateUser), so any user
--    could edit every profile. 034's "Admins can update any profile"
--    (is_admin(), from profiles.role) replaces it. (035 already replaced the
--    matching SELECT policy.)
-- 2. 035's SELECT policy calls is_admin(), which was granted to authenticated
--    only: every signed-out read touching profiles (incl. other tables' admin
--    checks) would fail with "permission denied for function is_admin".
--    is_admin() returns false for anon, so granting it is safe.

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon;
