-- ── 043: delete_my_account() — self-service account deletion ────────────────
-- Profile → Account → "Delete account" calls this. Mirrors admin_delete_user()
-- (migration 034) but acts only on the caller (auth.uid()):
--   * deleting the auth user cascades to profiles, quiz_results, wishlists,
--     guides, itineraries, trip membership and the itinerary rate-limit log;
--     trips they created and partner forms keep their row with the link
--     set to NULL (so trip mates keep their trip)
--   * reviews don't cascade, so they're deleted first
--   * bookings are payment records (kept 7 years): an account with bookings is
--     NOT deleted here — the page tells the user to email privacy@vtopia.world
--   * the last admin can't delete themselves (the site would have no admin)
-- Safe to re-run. Apply: Supabase Dashboard → SQL Editor.

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  me         uuid := auth.uid();
  n_bookings integer;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Sign in to delete your account' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO n_bookings FROM public.bookings WHERE user_id = me;
  IF n_bookings > 0 THEN
    RAISE EXCEPTION 'Your account has % booking(s). Bookings are payment records we must keep, so email privacy@vtopia.world and we''ll delete everything else.', n_bookings
      USING ERRCODE = 'P0001';
  END IF;

  -- Lock the admin rows first, so two last admins deleting at the same moment
  -- run one after the other: the second then sees it is the only admin left.
  PERFORM 1 FROM public.profiles WHERE role = 'admin' FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND role = 'admin')
     AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin' AND id <> me) THEN
    RAISE EXCEPTION 'You are the only admin. Make someone else an admin first.'
      USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.reviews WHERE user_id = me;
  DELETE FROM auth.users WHERE id = me;
EXCEPTION
  WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Some of your records can''t be removed automatically. Email privacy@vtopia.world and we''ll finish it (%).', SQLERRM
      USING ERRCODE = 'P0001';
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

-- Check: should return one row.
-- select proname from pg_proc where proname = 'delete_my_account';
