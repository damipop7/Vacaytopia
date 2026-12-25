-- 038: menus taken from each venue's own website (scripts/fetchMenus.ts).
--
-- Free pipeline, no paid APIs: menu photos and PDFs are linked (never copied),
-- items come from schema.org data or menu text on the venue's site, or from
-- photo menus read in a Claude Code session (--export / --import).
-- Kept out of `experiences` so Browse's catalogue query stays small.
--
-- Public read (it is the venue's public menu); writes only with the service
-- role, i.e. the script. Apply in Supabase Dashboard → SQL Editor.

CREATE TABLE IF NOT EXISTS public.experience_menus (
  experience_id uuid PRIMARY KEY REFERENCES public.experiences(id) ON DELETE CASCADE,
  menu_url      text,                           -- the venue page the menu came from
  photo_urls    text[] NOT NULL DEFAULT '{}',   -- pictures of the menu, on the venue's site
  pdf_urls      text[] NOT NULL DEFAULT '{}',
  items         jsonb  NOT NULL DEFAULT '[]',   -- [{section, name, description, price}]
  price_min     numeric(7,2),
  price_max     numeric(7,2),
  source        text NOT NULL
                CHECK (source IN ('jsonld', 'text', 'photos', 'pdf', 'link', 'session')),
  fetched_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(items) = 'array'),
  CHECK (price_min IS NULL OR price_max IS NULL OR price_min <= price_max)
);

ALTER TABLE public.experience_menus ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Menus are public" ON public.experience_menus;
CREATE POLICY "Menus are public"
  ON public.experience_menus
  FOR SELECT
  USING (true);

REVOKE ALL ON public.experience_menus FROM anon, authenticated;
GRANT SELECT ON public.experience_menus TO anon, authenticated;
