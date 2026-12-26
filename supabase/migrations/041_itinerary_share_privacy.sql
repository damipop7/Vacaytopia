-- 041: itineraries were readable and writable by anyone.
-- Two policies added in the dashboard ("Public can read itineraries by id" with
-- USING (true), "Anyone can insert itineraries" WITH CHECK (true)) let anyone with
-- the public key list every saved plan — owner user_id, dates, budget, interests —
-- and insert rows. Generating a plan already requires sign-in.
--
-- Now: owners read/insert/delete their own rows (existing policies), and a share
-- link reads ONE plan by its unguessable uuid through get_shared_itinerary(),
-- which returns only what the share page shows (no user_id).

DROP POLICY IF EXISTS "Public can read itineraries by id" ON public.itineraries;
DROP POLICY IF EXISTS "Anyone can insert itineraries" ON public.itineraries;

CREATE OR REPLACE FUNCTION public.get_shared_itinerary(p_id uuid)
RETURNS TABLE (
  id uuid,
  city text,
  start_date date,
  end_date date,
  budget text,
  interests text[],
  itinerary_data jsonb,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.city, i.start_date, i.end_date, i.budget, i.interests, i.itinerary_data, i.created_at
  FROM public.itineraries i
  WHERE i.id = p_id
$$;

REVOKE ALL ON FUNCTION public.get_shared_itinerary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_itinerary(uuid) TO anon, authenticated;
