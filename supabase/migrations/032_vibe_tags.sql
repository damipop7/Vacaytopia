-- Migration: vibe tags + review sentiment per experience
-- Run this in Supabase Dashboard -> SQL Editor
--
-- Filled by scripts/tagExperiences.ts from Google Places reviews/attributes and
-- the listing's own data. Only DERIVED values are stored (tags, a score, short
-- phrases in Vtopia's own words) — never review text or reviewer names.
-- Vocabulary lives in src/lib/vibeTags.ts. Kept separate from `tags`
-- (OSM/cuisine/category tags) so the two pipelines never overwrite each other.

ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS vibe_tags         TEXT[]       NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS sentiment_score   NUMERIC(3,2)
    CHECK (sentiment_score IS NULL OR (sentiment_score >= -1 AND sentiment_score <= 1)),
  ADD COLUMN IF NOT EXISTS sentiment_label   TEXT         NOT NULL DEFAULT 'unknown'
    CHECK (sentiment_label IN ('positive', 'mixed', 'negative', 'unknown')),
  ADD COLUMN IF NOT EXISTS vibe_summary      TEXT
    CHECK (vibe_summary IS NULL OR char_length(vibe_summary) <= 200),
  ADD COLUMN IF NOT EXISTS vibe_highlights   TEXT[]       NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS vibe_watchouts    TEXT[]       NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS vibe_review_count INTEGER      NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tag_sources       TEXT[]       NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tags_updated_at   TIMESTAMPTZ;

-- Fast "has all of these tags" filters (vibe_tags @> ARRAY['free','drinks'])
CREATE INDEX IF NOT EXISTS experiences_vibe_tags_gin
  ON public.experiences USING GIN (vibe_tags);
