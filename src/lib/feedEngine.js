/**
 * The "For you" feed engine — TikTok-style adaptive ranking on top of the
 * recommendation engine (scoreExperience) and listing quality.
 *
 * How it learns: every card produces a signal (lingered, skipped, liked,
 * opened, "more like this", "not for me"). Signals nudge a taste profile of
 * category and vibe-tag weights; the next cards are picked with the updated
 * profile, so the feed adapts while you swipe. A share of slots explores
 * something new so the feed never collapses into one thing.
 *
 * Privacy: the profile is implicit behaviour, so it lives only in this browser
 * tab (sessionStorage) and is gone when the tab closes. Nothing here is sent to
 * a server. Explicit choices are saved separately: likes through the wishlist,
 * "Been here" (+ loved it / not for me) through experience_visits (migration
 * 044, signed-in users only). Those explicit choices feed historyProfile().
 */
import { scoreExperience } from '../hooks/useRecommendations'
import { normalizeVibeTags, vibeTagLabel } from './vibeTags'
import { spotScore } from './districts'

export const SIGNALS = {
  like: 1.5,   // double-tap / heart
  more: 1.2,   // "more like this"
  open: 0.8,   // opened details / directions
  dwell: 0.5,  // lingered on the card
  skip: -0.3,  // swiped past quickly
  hide: -1.5,  // "not for me"
}
export const DWELL_MS = 3500      // in view this long = lingered
export const SKIP_MS = 1200       // gone this fast = skipped
const DECAY = 0.94                // older taste fades as new signals arrive
const CLAMP = 5
const EXPLORE_EVERY = 6           // at least one "something new" per 6 cards
const EXPLORE_RATE = 0.12

export const emptyProfile = () => ({ cats: {}, tags: {}, signals: 0 })

const clamp = v => Math.max(-CLAMP, Math.min(CLAMP, v))

/** Signal from how long a card stayed on screen (null = no signal). */
export function dwellSignal(ms) {
  if (ms >= DWELL_MS) return 'dwell'
  if (ms > 0 && ms < SKIP_MS) return 'skip'
  return null
}

/** New profile after `signal` on `exp` (pure — returns a copy). */
export function applySignal(profile, exp, signal) {
  const w = SIGNALS[signal]
  if (!w || !exp) return profile
  const decay = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v * DECAY]).filter(([, v]) => Math.abs(v) > 0.01))
  const cats = decay(profile.cats)
  const tags = decay(profile.tags)
  if (exp.category) cats[exp.category] = clamp((cats[exp.category] ?? 0) + w)
  const t = normalizeVibeTags(exp.vibe_tags).slice(0, 5)
  for (const slug of t) tags[slug] = clamp((tags[slug] ?? 0) + w * 0.6)
  return { cats, tags, signals: profile.signals + 1 }
}

/**
 * Taste from places the user marked "Been here": loved = like, not for me = hide,
 * no answer = opened. `visits` = Map(experience id → { loved }), `byId` = Map of
 * listings. Built fresh each time from the saved choices, never stored.
 */
export function historyProfile(visits, byId) {
  let p = emptyProfile()
  for (const [id, v] of visits ?? []) {
    const exp = byId.get(id)
    if (!exp) continue
    p = applySignal(p, exp, v.loved === true ? 'like' : v.loved === false ? 'hide' : 'open')
  }
  return p
}

/** Session taste on top of history taste (both kept within the same bounds). */
export function combineProfiles(a, b) {
  const sum = (x, y) => {
    const out = { ...x }
    for (const [k, v] of Object.entries(y)) out[k] = clamp((out[k] ?? 0) + v)
    return out
  }
  return { cats: sum(a.cats, b.cats), tags: sum(a.tags, b.tags), signals: a.signals + b.signals }
}

/** A loved place this listing is like (same category and a shared vibe), or null. */
export function lovedMatch(exp, loved = []) {
  const tags = new Set(normalizeVibeTags(exp.vibe_tags))
  return loved.find(l => l.id !== exp.id && l.category === exp.category
    && normalizeVibeTags(l.vibe_tags).some(t => tags.has(t))) ?? null
}

/** How well `exp` matches the session taste, in (-1, 1). */
export function tasteScore(profile, exp) {
  const c = profile.cats[exp.category] ?? 0
  const t = normalizeVibeTags(exp.vibe_tags)
  const tagAvg = t.length ? t.reduce((s, slug) => s + (profile.tags[slug] ?? 0), 0) / t.length : 0
  return Math.tanh((c + tagAvg * 1.5) / 3)
}

/** Recommendation-engine score scaled to 0..1 (quiz users max ~100, others rating×10). */
export function baseScore(exp, prefs = {}) {
  const raw = scoreExperience({ ...exp, rating: Number(exp.rating) || 0, price_per_person: Number(exp.price_per_person) || 0 }, prefs.quizAnswers ?? null, prefs.savedIds ?? [])
  return Math.max(0, Math.min(1, raw / (prefs.quizAnswers ? 100 : 50)))
}

/** Rating weighted by review count, scaled to ~0..1. */
export const qualityScore = exp => Math.min(1, spotScore(exp) / 17)

export function rankScore(exp, { profile, prefs }) {
  const taste = tasteScore(profile, exp)
  // the more signals, the more the session taste counts (TikTok warms up fast)
  const tasteWeight = Math.min(0.45, 0.1 + profile.signals * 0.035)
  const lovedBoost = lovedMatch(exp, prefs?.loved) ? 0.08 : 0
  return (1 - tasteWeight) * (0.6 * baseScore(exp, prefs) + 0.4 * qualityScore(exp)) + tasteWeight * (taste + 1) / 2 + lovedBoost
}

/** Short, honest reason this card is here. */
export function reasonFor(exp, { profile, prefs, explore }) {
  if (explore) return 'Something new for you'
  const twin = lovedMatch(exp, prefs?.loved)
  if (twin) return `Because you loved ${twin.title}`
  const tags = normalizeVibeTags(exp.vibe_tags)
  const topTag = tags.map(t => [t, profile.tags[t] ?? 0]).sort((a, b) => b[1] - a[1])[0]
  if (topTag && topTag[1] >= 0.6) return `Because you like ${vibeTagLabel(topTag[0]).toLowerCase()}`
  if ((profile.cats[exp.category] ?? 0) >= 0.8) return `More ${exp.category.toLowerCase()} for you`
  if (prefs?.savedIds?.includes(exp.id)) return 'On your saved list'
  if (prefs?.quizAnswers && baseScore(exp, prefs) >= 0.7) return 'Matches your interests'
  if (qualityScore(exp) >= 0.8) return 'Kansas City favorite'
  return 'Popular in Kansas City'
}

/**
 * Pick the next `n` cards from `pool`, skipping `seen`, given the current
 * taste. Avoids three of one category in a row and mixes in exploration.
 * `recent` = categories of the last cards shown (most recent last).
 */
export function nextBatch(pool, { profile = emptyProfile(), prefs = {}, seen = new Set(), recent = [], position = 0 }, n = 4, rng = Math.random) {
  const hidden = new Set(Object.entries(profile.cats).filter(([, v]) => v <= -2.5).map(([k]) => k))
  // places marked "Been here" leave the feed (unless that's all that's left)
  const been = prefs.visitedIds ?? new Set()
  let candidates = pool.filter(e => !seen.has(e.id) && !been.has(e.id))
  if (!candidates.length) candidates = pool.filter(e => !seen.has(e.id))
  // categories the visitor keeps rejecting drop out — unless that's all that's left
  const visible = candidates.filter(e => !hidden.has(e.category))
  if (visible.length) candidates = visible
  const scored = candidates.map(e => ({ e, s: rankScore(e, { profile, prefs }) })).sort((a, b) => b.s - a.s)
  const out = []
  const used = new Set()
  const cats = [...recent]

  for (let slot = 0; slot < n && used.size < scored.length; slot++) {
    const pos = position + slot
    const explore = profile.signals >= 3 && (pos % EXPLORE_EVERY === EXPLORE_EVERY - 1 || rng() < EXPLORE_RATE)
    let pick = null
    if (explore) {
      // best-quality card from the category the session has engaged with least
      const engaged = c => Math.abs(profile.cats[c] ?? 0)
      pick = scored
        .filter(x => !used.has(x.e.id) && x.e.category !== cats[cats.length - 1])
        .sort((a, b) => engaged(a.e.category) - engaged(b.e.category) || qualityScore(b.e) - qualityScore(a.e))[0]
    }
    if (!pick) {
      const last2 = cats.slice(-2)
      const streak = last2.length === 2 && last2[0] === last2[1] ? last2[0] : null
      pick = scored.find(x => !used.has(x.e.id) && x.e.category !== streak) ?? scored.find(x => !used.has(x.e.id))
    }
    if (!pick) break
    used.add(pick.e.id)
    cats.push(pick.e.category)
    out.push({ ...pick.e, _feedReason: reasonFor(pick.e, { profile, prefs, explore }), _feedExplore: explore })
  }
  return out
}

// ── Session persistence (this tab only) ─────────────────────────────────────

export const FEED_SESSION_KEY = 'vtopia_feed_session'

export function loadSession(storage = globalThis.sessionStorage) {
  try {
    const raw = storage?.getItem(FEED_SESSION_KEY)
    if (!raw) return { profile: emptyProfile(), seen: [] }
    const { profile, seen } = JSON.parse(raw)
    return { profile: { ...emptyProfile(), ...profile }, seen: Array.isArray(seen) ? seen.slice(-500) : [] }
  } catch {
    return { profile: emptyProfile(), seen: [] }
  }
}

export function saveSession({ profile, seen }, storage = globalThis.sessionStorage) {
  try { storage?.setItem(FEED_SESSION_KEY, JSON.stringify({ profile, seen: [...seen].slice(-500) })) } catch { /* private mode / full */ }
}

export function clearSession(storage = globalThis.sessionStorage) {
  try { storage?.removeItem(FEED_SESSION_KEY) } catch { /* ignore */ }
}
