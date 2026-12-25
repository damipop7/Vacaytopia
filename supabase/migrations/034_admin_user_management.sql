-- 034: admins can change roles and delete users; nobody else can change a role.
--
-- Why "Set role" in the admin dashboard never saved: the only UPDATE policy on
-- profiles was `auth.uid() = id` (own row). An admin updating someone else's row
-- matched zero rows, PostgREST returned success with nothing changed, and the
-- page showed the new role until the next reload.
--
-- The same policy let ANY signed-in user set their own role (e.g. to 'admin')
-- with a direct API call, and the INSERT policy (`with check (true)`) let a
-- caller create a profile row with any role. Fixed here with a trigger.
--
-- Apply in Supabase Dashboard → SQL Editor (or `supabase db push`).

-- ── is_admin(): SECURITY DEFINER so policies can use it without RLS recursion ──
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

-- ── Admins may update any profile (own-row policy from 001 stays) ─────────────
DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
  ON public.profiles
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ── Only admins change roles ──────────────────────────────────────────────────
-- Requests from the app carry an end-user JWT (auth.uid() is set). Server-side
-- work — the signup trigger, the SQL editor, service-role functions — has no
-- end user (auth.uid() is null) and is trusted.
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS DISTINCT FROM 'user' AND NOT public.is_admin() THEN
      NEW.role := 'user';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only admins can change roles' USING ERRCODE = '42501';
    END IF;
    IF OLD.id = auth.uid() AND OLD.role = 'admin' THEN
      RAISE EXCEPTION 'You can''t change your own admin role — ask another admin' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role ON public.profiles;
CREATE TRIGGER protect_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- ── admin_delete_user(): remove an account and its personal data ─────────────
-- Deleting the auth user cascades to profiles, quiz_results, wishlists, guides,
-- itineraries and trip membership. Reviews don't cascade, so they're deleted
-- here. Bookings are payment records: a user with bookings is not deleted.
CREATE OR REPLACE FUNCTION public.admin_delete_user(target uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  n_bookings integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied — admin only' USING ERRCODE = '42501';
  END IF;
  IF target = auth.uid() THEN
    RAISE EXCEPTION 'You can''t delete your own account here' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = target) THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*) INTO n_bookings FROM public.bookings WHERE user_id = target;
  IF n_bookings > 0 THEN
    -- P0001, not 23503: the handler below would otherwise swallow this message
    RAISE EXCEPTION 'This user has % booking(s). Bookings are payment records, so the account can''t be deleted.', n_bookings
      USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.reviews WHERE user_id = target;
  DELETE FROM auth.users WHERE id = target;
EXCEPTION
  WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'This user still owns records that can''t be removed automatically (%).', SQLERRM
      USING ERRCODE = '23503';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
