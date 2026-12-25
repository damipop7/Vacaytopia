-- 037: remove made-up numbers from listings created by the old sync-osm-places
-- edge function (deleted in the same change).
--
-- That function filled rating (random 3.5–5.0), review_count (random 50–850)
-- and price_per_person (random within a category range) for every place it
-- imported from OpenStreetMap. Those values were shown on cards and, because
-- Browse sorted by rating, pushed these listings above every real one.
--
-- Reset them to the same "unknown" values the rest of the catalogue uses:
-- rating 0 / review_count 0 (= no Vtopia reviews yet) and price 0 with no tier.
-- Real Google data (google_rating, google_review_count, google_place_id) is
-- left untouched.

UPDATE public.experiences
SET rating           = 0,
    review_count     = 0,
    price_per_person = 0,
    price_tier       = NULL
WHERE source = 'osm';
