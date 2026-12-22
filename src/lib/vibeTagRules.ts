/**
 * Deterministic tag rules + the DB payload for vibe tags.
 *
 * Facts that Google Places states as booleans (servesCocktails, outdoorSeating…)
 * and facts already on the listing (experience_type, OSM cuisine tags) become
 * tags directly — no AI needed, and they can't be hallucinated. The AI
 * (scripts/tagExperiences.ts) adds the subjective tags (#date-night,
 * #hidden-gem…) and sentiment from reviews.
 *
 * Privacy: buildTagRow() whitelists the columns written to the database.
 * Review text and reviewer names are used in memory only and never stored.
 */
import { normalizeVibeTags, isVibeTag } from './vibeTags'

/** Subset of a Google Places (New) Place Details response we use. */
export interface PlaceSignals {
  priceLevel?: string
  servesBeer?: boolean
  servesWine?: boolean
  servesCocktails?: boolean
  servesCoffee?: boolean
  servesBrunch?: boolean
  servesDessert?: boolean
  servesVegetarianFood?: boolean
  outdoorSeating?: boolean
  liveMusic?: boolean
  goodForChildren?: boolean
  goodForGroups?: boolean
  goodForWatchingSports?: boolean
  allowsDogs?: boolean
  reservable?: boolean
  takeout?: boolean
  accessibilityOptions?: { wheelchairAccessibleEntrance?: boolean }
  regularOpeningHours?: {
    periods?: Array<{
      open?: { day?: number; hour?: number; minute?: number }
      close?: { day?: number; hour?: number; minute?: number }
    }>
  }
}

export interface ListingSignals {
  category?: string | null
  experience_type?: string | null
  tags?: string[] | null
}

/** Open until 11pm or later on any day (including closing after midnight). */
export function closesLate(hours: PlaceSignals['regularOpeningHours']): boolean {
  for (const p of hours?.periods ?? []) {
    const open = p.open
    const close = p.close
    if (!open || !close) continue // no close = open 24h on that day; not "late night" per se
    if (close.day !== undefined && open.day !== undefined && close.day !== open.day) {
      // Closes after midnight — only count it if it's a real late close, not an early-morning open
      if ((close.hour ?? 0) <= 5) return true
    }
    if ((close.hour ?? 0) >= 23) return true
  }
  return false
}

const PLACE_RULES: Array<[keyof PlaceSignals, string[]]> = [
  ['servesCocktails',       ['cocktails', 'drinks']],
  ['servesWine',            ['wine', 'drinks']],
  ['servesBeer',            ['drinks']],
  // servesCoffee / servesDessert are true for nearly every restaurant, so they
  // don't distinguish anything; #coffee / #sweet-treats come from cuisine tags.
  ['servesBrunch',          ['brunch']],
  ['servesVegetarianFood',  ['vegetarian-friendly']],
  ['outdoorSeating',        ['outdoor-seating']],
  ['liveMusic',             ['live-music']],
  ['goodForChildren',       ['family-friendly']],
  ['goodForGroups',         ['group-friendly']],
  ['goodForWatchingSports', ['game-day']],
  ['allowsDogs',            ['dog-friendly']],
  ['reservable',            ['reservations']],
  ['takeout',               ['takeout']],
]

/** Tags from Google's structured attributes. */
export function tagsFromPlace(place: PlaceSignals | null | undefined, listing: ListingSignals = {}): string[] {
  if (!place) return []
  const out: string[] = []
  for (const [field, tags] of PLACE_RULES) {
    if (place[field] === true) out.push(...tags)
  }
  if (place.priceLevel === 'PRICE_LEVEL_FREE') out.push('free')
  if (place.priceLevel === 'PRICE_LEVEL_INEXPENSIVE' && listing.category === 'Food & Drink') out.push('cheap-eats')
  if (place.priceLevel === 'PRICE_LEVEL_VERY_EXPENSIVE') out.push('splurge')
  if (place.accessibilityOptions?.wheelchairAccessibleEntrance === true) out.push('accessible')
  if (closesLate(place.regularOpeningHours)) out.push('open-late')
  return normalizeVibeTags(out)
}

const CUISINE_RULES: Array<[RegExp, string[]]> = [
  [/^cuisine:(barbecue|bbq)$/,              ['bbq']],
  [/^cuisine:(coffee|coffee_shop|cafe)$/,   ['coffee']],
  [/^cuisine:(brewery|beer)$/,              ['craft-beer', 'drinks']],
  [/^cuisine:(cocktail|cocktails)$/,        ['cocktails', 'drinks']],
  [/^cuisine:(wine|winery)$/,               ['wine', 'drinks']],
  [/^cuisine:(ice_cream|bakery|dessert|donut|frozen_yogurt)$/, ['sweet-treats']],
  [/^cuisine:sports$/,                      ['game-day']],
]

/**
 * Tags from data already on the listing. Note: `price_per_person = 0` is NOT
 * treated as free — in this dataset 0 usually means "price unknown". Only the
 * curated experience_type says something is free.
 */
export function tagsFromListing(listing: ListingSignals): string[] {
  const out: string[] = []
  switch (listing.experience_type) {
    case 'outdoor_free':
    case 'cultural_free':
      out.push('free'); break
    case 'food_walkup':
    case 'nightlife_walkin':
      out.push('walk-in'); break
    case 'restaurant_reserve':
      out.push('reservations'); break
  }
  if (listing.category === 'Outdoors') out.push('outdoors')
  for (const tag of listing.tags ?? []) {
    for (const [re, tags] of CUISINE_RULES) if (re.test(tag)) out.push(...tags)
  }
  return normalizeVibeTags(out)
}

/**
 * Final tag order: the AI's tags first (it orders them most-defining first),
 * then rule-derived facts it didn't mention. Capped so cards stay readable.
 */
/** Rule tags true of most listings: shown after the distinctive ones. */
const LOW_SIGNAL = ['drinks', 'family-friendly', 'group-friendly', 'reservations', 'walk-in', 'takeout', 'accessible']

/** Distinctive rule tags first (#bbq, #free, #live-music), generic ones last; otherwise stable. */
export function rankRuleTags(tags: unknown): string[] {
  const list = normalizeVibeTags(tags)
  const weight = (t: string) => {
    const i = LOW_SIGNAL.indexOf(t)
    return i < 0 ? -1 : i
  }
  return list.map((t, i) => ({ t, i })).sort((a, b) => weight(a.t) - weight(b.t) || a.i - b.i).map(x => x.t)
}

export function mergeVibeTags(aiTags: unknown, ruleTags: unknown, max = 12): string[] {
  const merged = normalizeVibeTags([...normalizeVibeTags(aiTags), ...rankRuleTags(ruleTags)])
  return merged.slice(0, max)
}

export interface AiTagResult {
  tags?: unknown
  sentiment_score?: unknown
  sentiment_label?: unknown
  summary?: unknown
  highlights?: unknown
  watchouts?: unknown
}

const SENTIMENT_LABELS = new Set(['positive', 'mixed', 'negative', 'unknown'])

function cleanPhrases(list: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(list)) return []
  return list
    .filter((s): s is string => typeof s === 'string')
    .map(s => s.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim())
    .filter(s => s.length > 0 && s.length <= maxLen)
    .slice(0, maxItems)
}

/** Validate/clamp what the model returned (structured output still needs bounds). */
export function sanitizeAiResult(ai: AiTagResult | null | undefined, reviewCount: number) {
  const label = typeof ai?.sentiment_label === 'string' && SENTIMENT_LABELS.has(ai.sentiment_label)
    ? ai.sentiment_label : 'unknown'
  let score = typeof ai?.sentiment_score === 'number' && Number.isFinite(ai.sentiment_score)
    ? Math.max(-1, Math.min(1, ai.sentiment_score)) : null
  // No reviews → no sentiment, whatever the model said
  if (reviewCount === 0) score = null
  const summary = typeof ai?.summary === 'string'
    ? ai.summary.replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) : ''
  return {
    tags: normalizeVibeTags(ai?.tags).filter(isVibeTag),
    sentiment_score: score === null ? null : Math.round(score * 100) / 100,
    sentiment_label: reviewCount === 0 ? 'unknown' : label,
    summary,
    highlights: cleanPhrases(ai?.highlights, 3, 60),
    watchouts: cleanPhrases(ai?.watchouts, 2, 60),
  }
}

/**
 * A listing packaged for tagging inside a Claude Code session (the free AI path).
 * Keeps only what tagging needs: review rating + text. Reviewer names, photos
 * and profile links from Google are dropped here. The file is temporary and
 * deleted on import.
 */
export function buildExportRecord(
  listing: { id: string; title: string; category?: string | null; description?: string | null; google_rating?: number | null },
  place: { editorialSummary?: { text?: string }; reviews?: Array<{ rating?: number; text?: { text?: string } }> } | null,
  ruleTags: string[],
) {
  return {
    id: listing.id,
    title: listing.title,
    category: listing.category ?? null,
    description: listing.description ? listing.description.slice(0, 600) : null,
    google_summary: place?.editorialSummary?.text ?? null,
    google_rating: listing.google_rating ?? null,
    rule_tags: ruleTags,
    reviews: (place?.reviews ?? [])
      .map(r => ({ rating: r.rating ?? null, text: (r.text?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200) }))
      .filter(r => r.text),
  }
}

/** Validate a results file written back by the session-tagging step. */
export function parseImportResults(raw: unknown): Array<{ id: string; reviewCount: number; ai: ReturnType<typeof sanitizeAiResult> }> {
  if (!Array.isArray(raw)) throw new Error('results file must be a JSON array')
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  return raw.map((r, i) => {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !uuid.test(r.id)) {
      throw new Error(`result ${i}: missing or invalid id`)
    }
    const reviewCount = Number.isInteger(r.review_count) && r.review_count >= 0 ? r.review_count : 0
    return { id: r.id, reviewCount, ai: sanitizeAiResult(r, reviewCount) }
  })
}

/** Columns the tagging script may write. Nothing else reaches the database. */
export const TAG_ROW_COLUMNS = [
  'vibe_tags', 'sentiment_score', 'sentiment_label', 'vibe_summary',
  'vibe_highlights', 'vibe_watchouts', 'vibe_review_count', 'tag_sources', 'tags_updated_at',
] as const

export function buildTagRow(input: {
  aiTags?: unknown
  ruleTags?: unknown
  ai: ReturnType<typeof sanitizeAiResult> | null
  reviewCount: number
  sources: string[]
  now?: Date
}): Record<(typeof TAG_ROW_COLUMNS)[number], unknown> {
  return {
    vibe_tags:         mergeVibeTags(input.aiTags ?? input.ai?.tags, input.ruleTags),
    sentiment_score:   input.ai?.sentiment_score ?? null,
    sentiment_label:   input.ai?.sentiment_label ?? 'unknown',
    vibe_summary:      input.ai?.summary || null,
    vibe_highlights:   input.ai?.highlights ?? [],
    vibe_watchouts:    input.ai?.watchouts ?? [],
    vibe_review_count: input.reviewCount,
    tag_sources:       [...new Set(input.sources)],
    tags_updated_at:   (input.now ?? new Date()).toISOString(),
  }
}
