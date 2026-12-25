/**
 * Natural-language search — "cheap date night with live music" → structured
 * filters → one Supabase query over every active KC listing.
 *
 * The `nl-search` edge function asks Claude to turn the sentence into
 * `NlFilters`. Everything here is pure and shared by the client:
 *   - sanitizeNlFilters  never trust the model (or the network): clamp + whitelist
 *   - parseQueryLocally  rule-based fallback when the AI is unreachable
 *   - applyNlFilters     filters → Supabase query builder
 *   - rankNlResults      order rows by how well they match
 *   - describeNlFilters  human-readable chips ("Date night", "Under $30")
 *
 * Queries are never stored (see feedback: no customer data storage).
 */
import { VIBE_TAGS, isVibeTag, vibeTagLabel, normalizeVibeTags } from './vibeTags'
import { priceInfo, priceTierOf } from './price'

export const NL_CATEGORIES = [
  'Food & Drink', 'Outdoors', 'Nightlife', 'Sports', 'Arts & Culture', 'Wellness',
] as const
export type NlCategory = typeof NL_CATEGORIES[number]

export const NL_MAX_QUERY_LEN = 200
export const NL_MAX_KEYWORDS = 3
export const NL_RESULT_LIMIT = 60
/** Rows fetched before ranking — ranking only the first 60 the DB happens to
 *  return would miss better matches further down. */
export const NL_FETCH_LIMIT = 300

export interface NlFilters {
  categories: NlCategory[]
  vibe_tags: string[]
  max_price: number | null
  open_now: boolean
  keywords: string[]
  summary: string
}

export const EMPTY_NL_FILTERS: NlFilters = {
  categories: [], vibe_tags: [], max_price: null, open_now: false, keywords: [], summary: '',
}

/** True when a query reads like a sentence rather than a name lookup. */
export function looksLikeNaturalLanguage(query: string): boolean {
  return query.trim().split(/\s+/).filter(Boolean).length >= 3
}

/** Keywords end up inside a PostgREST `or=(...)` expression, so only plain
 *  letters, digits, spaces, apostrophes and hyphens survive. */
export function cleanKeyword(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.toLowerCase().replace(/[^a-z0-9' -]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30)
}

export function sanitizeNlFilters(raw: unknown): NlFilters {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

  const categories = Array.isArray(r.categories)
    ? [...new Set(r.categories.filter((c): c is NlCategory => (NL_CATEGORIES as readonly string[]).includes(c as string)))]
    : []

  const price = typeof r.max_price === 'number' ? r.max_price : Number.NaN
  const max_price = Number.isFinite(price) && price >= 0 ? Math.min(Math.round(price), 500) : null

  const keywords = Array.isArray(r.keywords)
    ? [...new Set(r.keywords.map(cleanKeyword).filter(k => k.length >= 2))].slice(0, NL_MAX_KEYWORDS)
    : []

  const summary = typeof r.summary === 'string' ? r.summary.replace(/[<>]/g, '').trim().slice(0, 120) : ''

  return {
    categories,
    vibe_tags: normalizeVibeTags(r.vibe_tags).slice(0, 5),
    max_price,
    open_now: r.open_now === true,
    keywords,
    summary,
  }
}

export function isEmptyNlFilters(f: NlFilters): boolean {
  return !f.categories.length && !f.vibe_tags.length && f.max_price === null && !f.open_now && !f.keywords.length
}

// ── Rule-based fallback ──────────────────────────────────────────────────────

const PHRASE_TAGS: Array<[RegExp, string]> = [
  [/\bdate( night)?\b|\bromantic\b|\banniversary\b/, 'date-night'],
  [/\blive music\b|\bjazz\b|\bconcerts?\b|\bband\b/, 'live-music'],
  [/\bbbq\b|\bbarbe?cue\b|\bburnt ends\b|\bribs\b/, 'bbq'],
  [/\bbrunch\b/, 'brunch'],
  [/\bcocktails?\b/, 'cocktails'],
  [/\bbeers?\b|\bbrewer(y|ies)\b/, 'craft-beer'],
  [/\bwine\b|\bwiner(y|ies)\b/, 'wine'],
  [/\bcoffee\b|\bcafe\b|\bespresso\b/, 'coffee'],
  [/\bdrinks?\b|\bbars?\b/, 'drinks'],
  [/\bkids?\b|\bfamily\b|\bchildren\b/, 'family-friendly'],
  [/\bgroups?\b|\bparty\b|\bbachelor(ette)?\b|\bfriends\b/, 'group-friendly'],
  [/\bhidden gems?\b|\bunderrated\b|\boff the beaten\b/, 'hidden-gem'],
  [/\blocals?\b|\blocal favou?rite\b/, 'local-favorite'],
  [/\bclassic\b|\biconic\b|\bmust[- ]?(see|do)\b/, 'kc-classic'],
  [/\brooftop\b/, 'rooftop'],
  [/\bviews?\b|\bskyline\b/, 'views'],
  [/\bpatio\b|\boutdoor seating\b/, 'outdoor-seating'],
  [/\bdanc(e|ing)\b/, 'dancing'],
  [/\bgame day\b|\bwatch the game\b|\bsports bar\b/, 'game-day'],
  [/\bdogs?\b|\bpups?\b/, 'dog-friendly'],
  [/\bwheelchair\b|\baccessible\b/, 'accessible'],
  [/\blate night\b|\bopen late\b|\bafter midnight\b/, 'open-late'],
  [/\brain(y)?\b|\bindoors?\b/, 'rainy-day'],
  [/\bhistor(y|ic|ical)\b/, 'history'],
  [/\bchill\b|\brelax(ed|ing)?\b|\bquiet\b|\blow[- ]key\b/, 'chill'],
  [/\blively\b|\bbuzzing\b|\bfun\b/, 'lively'],
  [/\bvegetarian\b|\bvegan\b/, 'vegetarian-friendly'],
  [/\bdessert\b|\bice cream\b|\bbaker(y|ies)\b|\bsweets?\b/, 'sweet-treats'],
  [/\bquick\b|\bgrab a bite\b/, 'quick-bite'],
  [/\bhands[- ]on\b|\bclass(es)?\b|\bworkshop\b/, 'hands-on'],
  [/\bwalk\b|\bstroll\b|\bhike\b|\btrails?\b/, 'scenic-walk'],
  [/\binstagram(mable)?\b|\bphotogenic\b/, 'instagrammable'],
  [/\bsplurge\b|\bfancy\b|\bupscale\b|\bfine dining\b/, 'splurge'],
  [/\bcheap eats\b/, 'cheap-eats'],
]

const PHRASE_CATEGORIES: Array<[RegExp, NlCategory]> = [
  [/\b(food|eat|eats|restaurants?|dinner|lunch|breakfast|brunch|bbq|tacos?|pizza)\b/, 'Food & Drink'],
  [/\b(nightlife|clubs?|bars?|nightclub)\b/, 'Nightlife'],
  [/\b(outdoors?|parks?|hike|hiking|trails?|nature|lake)\b/, 'Outdoors'],
  [/\b(museums?|galler(y|ies)|art|arts|theat(er|re)|culture)\b/, 'Arts & Culture'],
  [/\b(spa|yoga|massage|wellness|sauna)\b/, 'Wellness'],
  [/\b(sports?|stadium|chiefs|royals|sporting|current|golf|bowling)\b/, 'Sports'],
]

const STOPWORDS = new Set((
  'a an the and or but for with without to of in on at near by from into my me i we us our ' +
  'some something somewhere place places spot spots thing things good great best nice cool fun ' +
  'want looking find show give get go going do can could would like kc kansas city tonight today ' +
  'weekend this that is are be under below less than cheap free open now price dollars bucks ' +
  'night date live music big small little new old lots ton really very also just ' +
  'around area somewhere anywhere visit visiting try trying'
).split(' '))

/** Generic words that only name a category — not useful as name/description keywords.
 *  Specific foods ("tacos", "pizza") stay keywords even though they imply Food & Drink. */
const GENERIC_CATEGORY_WORDS = new Set((
  'food eat eats restaurant restaurants dinner lunch breakfast nightlife club clubs bar bars ' +
  'nightclub outdoor outdoors park parks nature museum museums gallery galleries art arts ' +
  'culture theater theatre spa wellness sport sports stadium'
).split(' '))

export function parseQueryLocally(query: string): NlFilters {
  const q = query.toLowerCase().slice(0, NL_MAX_QUERY_LEN)

  const vibe_tags: string[] = []
  for (const [re, tag] of PHRASE_TAGS) if (re.test(q) && !vibe_tags.includes(tag)) vibe_tags.push(tag)

  const categories: NlCategory[] = []
  for (const [re, cat] of PHRASE_CATEGORIES) if (re.test(q) && !categories.includes(cat)) categories.push(cat)

  let max_price: number | null = null
  const priceMatch = q.match(/(?:under|below|less than|max|up to|<)\s*\$?\s*(\d{1,3})/) ?? q.match(/\$(\d{1,3})\b/)
  if (priceMatch) max_price = Number(priceMatch[1])
  else if (/\bfree\b/.test(q)) max_price = 0
  else if (/\b(cheap|budget|affordable|inexpensive)\b/.test(q)) max_price = 25
  if (max_price === 0 && !vibe_tags.includes('free')) vibe_tags.unshift('free')

  const open_now = /\bopen now\b|\bright now\b|\bopen (today|tonight)\b/.test(q)

  const tagWords = new Set(vibe_tags.flatMap(t => t.split('-')))
  const keywords = q.replace(/[^a-z0-9' ]/g, ' ').split(/\s+/)
    .filter(w => w.length >= 3 && !STOPWORDS.has(w) && !tagWords.has(w) && !/^\d+$/.test(w))
    .filter(w => !GENERIC_CATEGORY_WORDS.has(w) && !PHRASE_TAGS.some(([re]) => re.test(w)))

  return sanitizeNlFilters({
    categories, vibe_tags, max_price, open_now, keywords,
    summary: '',
  })
}

// ── Query building ──────────────────────────────────────────────────────────

/** The subset of the Supabase query builder this module uses (keeps tests fake-able). */
export interface NlQueryBuilder {
  in(column: string, values: readonly string[]): NlQueryBuilder
  lte(column: string, value: number): NlQueryBuilder
  or(filters: string): NlQueryBuilder
  limit(n: number): NlQueryBuilder
}

/**
 * Hard constraints (category, price) are AND-ed. Soft signals (vibe tags,
 * keywords) are OR-ed so "date night + live music + jazz" still returns the
 * spots that hit two of three; rankNlResults then puts full matches first.
 */
export function applyNlFilters<Q extends NlQueryBuilder>(query: Q, f: NlFilters, limit = NL_FETCH_LIMIT): Q {
  let q: NlQueryBuilder = query
  if (f.categories.length) q = q.in('category', f.categories)
  if (f.max_price !== null) q = q.lte('price_per_person', f.max_price)
  const soft = nlOrExpression(f)
  if (soft) q = q.or(soft)
  return q.limit(limit) as Q
}

export function nlOrExpression(f: NlFilters): string {
  const parts: string[] = []
  const tags = f.vibe_tags.filter(isVibeTag)
  if (tags.length) parts.push(`vibe_tags.ov.{${tags.join(',')}}`)
  for (const k of f.keywords.map(cleanKeyword).filter(Boolean)) {
    parts.push(`title.ilike.*${k}*`, `description.ilike.*${k}*`)
  }
  return parts.join(',')
}

interface RankableExperience {
  title?: string | null
  description?: string | null
  vibe_tags?: unknown
  rating?: number | null
  google_rating?: number | null
}

export function nlMatchScore(exp: RankableExperience, f: NlFilters): number {
  const tags = normalizeVibeTags(exp.vibe_tags)
  const title = (exp.title ?? '').toLowerCase()
  const desc = (exp.description ?? '').toLowerCase()
  let score = 0
  for (const t of f.vibe_tags) if (tags.includes(t)) score += 10
  for (const k of f.keywords) {
    if (title.includes(k)) score += 8
    else if (desc.includes(k)) score += 4
  }
  return score
}

/** Highest price tier ($ = 1 … $$$$ = 4) that still fits a per-person budget. */
export function tierForBudget(max: number): number {
  return max < 15 ? 1 : max <= 40 ? 2 : max <= 80 ? 3 : 4
}

/**
 * Does a listing fit the search's budget? price_per_person = 0 means "no price on
 * file", not cheap — the server's lte filter lets those through, so judge them by
 * what we do know (menu range, price tier, Google price level):
 *  - 'over'    known to cost more → dropped
 *  - 'fits'    known to fit
 *  - 'unknown' nothing on file → kept, ranked below the ones that fit
 * A free search (max 0) only fits places that are genuinely free.
 */
export function nlBudgetFit(exp: Record<string, unknown>, max: number | null): 'fits' | 'unknown' | 'over' {
  if (max === null) return 'fits'
  const info = priceInfo(exp)
  if (max === 0) return info.kind === 'free' ? 'fits' : 'over'
  if (info.kind === 'free') return 'fits'
  const price = Number(exp.price_per_person)
  if (price > 0) return price <= max ? 'fits' : 'over'
  if (info.kind === 'range') return menuMin(exp) <= max ? 'fits' : 'over'
  const tier = priceTierOf(exp)
  if (tier) return tier <= tierForBudget(max) ? 'fits' : 'over'
  return 'unknown'
}

function menuMin(exp: Record<string, unknown>): number {
  const m = exp.experience_menus as { price_min?: number } | Array<{ price_min?: number }> | null | undefined
  const row = Array.isArray(m) ? m[0] : m
  return Number(row?.price_min)
}

export function rankNlResults<T extends RankableExperience>(rows: T[], f: NlFilters, limit = NL_RESULT_LIMIT): Array<T & { _nlScore: number }> {
  return rows
    .map(r => ({ r, fit: nlBudgetFit(r as Record<string, unknown>, f.max_price) }))
    .filter(x => x.fit !== 'over')
    .map(({ r, fit }) => ({ ...r, _nlScore: nlMatchScore(r, f) - (fit === 'unknown' ? 5 : 0) }))
    // ties: real (Google) rating first — Vtopia's own rating is 0 until it has reviews
    .sort((a, b) => b._nlScore - a._nlScore || (Number(b.google_rating) || Number(b.rating) || 0) - (Number(a.google_rating) || Number(a.rating) || 0))
    .slice(0, limit)
}

// ── Display ─────────────────────────────────────────────────────────────────

export function describeNlFilters(f: NlFilters): string[] {
  const chips: string[] = []
  for (const c of f.categories) chips.push(c)
  for (const t of f.vibe_tags) if (!(t === 'free' && f.max_price === 0)) chips.push(vibeTagLabel(t))
  if (f.max_price === 0) chips.push('Free')
  else if (f.max_price !== null) chips.push(`Under $${f.max_price}`)
  if (f.open_now) chips.push('Open now')
  for (const k of f.keywords) chips.push(`"${k}"`)
  return chips
}

/** Vocabulary lines for the model prompt (also used by tests to check the edge copy). */
export function vibeVocabularyForPrompt(): string {
  return VIBE_TAGS.map(t => `${t.slug}: ${t.meaning}`).join('\n')
}
