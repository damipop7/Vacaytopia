-- Migration: Vtopia serves Kansas City only
-- Run this in Supabase Dashboard -> SQL Editor
--
-- Hides every non-KC listing and city. Nothing is deleted: rows are only marked
-- inactive, so a city can be brought back later by flipping is_active.
-- Public RLS ("is_active = true") then keeps them out of every non-admin query.
--
-- As of 2026-12-19: 452 active non-KC experiences (Austin, NYC, Miami,
-- Las Vegas, New Orleans, Orlando) and 5 non-KC rows in `cities`.
-- 18 past bookings (Apr–Jun 2026) reference those experiences; they are kept,
-- and the Profile page shows "Listing no longer available" for them.

UPDATE public.experiences
SET is_active = false,
    updated_at = NOW()
WHERE city IS DISTINCT FROM 'Kansas City'
  AND is_active = true;

UPDATE public.cities
SET is_active = false
WHERE name IS DISTINCT FROM 'Kansas City'
  AND is_active = true;

-- `cities` never had a Kansas City row; add it so the table matches reality.
-- (`state` is NOT NULL in 001_initial_schema.)
INSERT INTO public.cities (name, slug, state, emoji, description, is_active, sort_order)
SELECT 'Kansas City', 'kansas-city', 'MO', '🥩',
       'World-famous BBQ, jazz history, and a thriving arts scene.', true, 0
WHERE NOT EXISTS (
  SELECT 1 FROM public.cities WHERE slug = 'kansas-city' OR name = 'Kansas City'
);
