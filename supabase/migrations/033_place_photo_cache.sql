-- 033: fresh listing photos (place-photo edge function) + website share images.
--
-- Google's Places photoUri links expire, so storing them in experiences.image_url
-- left most listing photos dead (403). Now:
--   * experiences.google_photos (existing, was empty) holds the place's Google
--     photo resource names — filled by the place-photo function, one lookup per
--     place. Its length tells the card gallery how many photos there are.
--   * place_photo_cache holds the short-lived links per (listing, photo #),
--     re-verified before reuse. Service-role only.
--   * place_photo_budget caps paid Google calls per day.
--   * experiences.site_image_url: the business website's own share image
--     (og:image), filled by scripts/fetchSiteImages.ts.

ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS site_image_url text DEFAULT NULL;

CREATE TABLE IF NOT EXISTS public.place_photo_cache (
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  idx           smallint NOT NULL CHECK (idx BETWEEN 0 AND 9),
  photo_uri     text NOT NULL,
  checked_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (experience_id, idx)
);
ALTER TABLE public.place_photo_cache ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.place_photo_budget (
  day   date PRIMARY KEY,
  calls integer NOT NULL DEFAULT 0
);
ALTER TABLE public.place_photo_budget ENABLE ROW LEVEL SECURITY;

-- Atomically reserve `n` paid calls for today; false once today's total would pass `cap`.
CREATE OR REPLACE FUNCTION public.take_photo_budget(n integer, cap integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  used integer;
BEGIN
  IF n > cap THEN
    RETURN false;
  END IF;
  INSERT INTO place_photo_budget AS b (day, calls) VALUES (current_date, n)
  ON CONFLICT (day) DO UPDATE SET calls = b.calls + n
    WHERE b.calls + n <= cap
  RETURNING calls INTO used;
  RETURN used IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.take_photo_budget(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_photo_budget(integer, integer) TO service_role;
