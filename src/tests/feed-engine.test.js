import { describe, it, expect } from 'vitest'
import {
  emptyProfile, applySignal, tasteScore, dwellSignal, nextBatch, rankScore, reasonFor, baseScore,
  loadSession, saveSession, clearSession, FEED_SESSION_KEY, DWELL_MS, SKIP_MS,
} from '../lib/feedEngine'

// deterministic RNG
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const mk = (id, category, tags = [], extra = {}) => ({
  id, title: `${category} ${id}`, category, vibe_tags: tags, rating: 4.4,
  google_rating: 4.4, google_review_count: 300, price_per_person: 20, city: 'Kansas City', ...extra,
})

const POOL = [
  ...Array.from({ length: 12 }, (_, i) => mk(`food${i}`, 'Food & Drink', ['bbq', 'cheap-eats'])),
  ...Array.from({ length: 12 }, (_, i) => mk(`night${i}`, 'Nightlife', ['live-music', 'cocktails'])),
  ...Array.from({ length: 12 }, (_, i) => mk(`out${i}`, 'Outdoors', ['free', 'views'])),
  ...Array.from({ length: 12 }, (_, i) => mk(`art${i}`, 'Arts & Culture', ['art', 'free'])),
]

describe('signals → taste profile', () => {
  it('likes raise the category and its tags; "not for me" lowers them', () => {
    const night = POOL.find(e => e.category === 'Nightlife')
    let p = applySignal(emptyProfile(), night, 'like')
    expect(p.cats.Nightlife).toBeGreaterThan(0)
    expect(p.tags['live-music']).toBeGreaterThan(0)
    p = applySignal(p, POOL[0], 'hide')
    expect(p.cats['Food & Drink']).toBeLessThan(0)
    expect(p.signals).toBe(2)
  })

  it('is pure and ignores unknown signals', () => {
    const p0 = emptyProfile()
    applySignal(p0, POOL[0], 'like')
    expect(p0).toEqual(emptyProfile())
    expect(applySignal(p0, POOL[0], 'nope')).toBe(p0)
  })

  it('older taste fades as new signals arrive', () => {
    let p = applySignal(emptyProfile(), POOL[0], 'like')
    const before = p.cats['Food & Drink']
    for (let i = 0; i < 10; i++) p = applySignal(p, mk('x' + i, 'Outdoors'), 'dwell')
    expect(p.cats['Food & Drink']).toBeLessThan(before)
  })

  it('weights stay bounded', () => {
    let p = emptyProfile()
    for (let i = 0; i < 50; i++) p = applySignal(p, POOL[0], 'like')
    expect(p.cats['Food & Drink']).toBeLessThanOrEqual(5)
    expect(tasteScore(p, POOL[0])).toBeLessThan(1)
  })

  it('dwell time maps to lingered / skipped / nothing', () => {
    expect(dwellSignal(DWELL_MS + 1)).toBe('dwell')
    expect(dwellSignal(SKIP_MS - 1)).toBe('skip')
    expect(dwellSignal((DWELL_MS + SKIP_MS) / 2)).toBeNull()
    expect(dwellSignal(0)).toBeNull()
  })
})

describe('nextBatch (adaptive ranking)', () => {
  it('never repeats a seen card and returns n cards', () => {
    const seen = new Set(['food0', 'night0'])
    const b = nextBatch(POOL, { seen }, 6, seeded())
    expect(b).toHaveLength(6)
    expect(b.some(e => seen.has(e.id))).toBe(false)
    expect(new Set(b.map(e => e.id)).size).toBe(6)
  })

  it('adapts: after liking nightlife, the next cards lean nightlife', () => {
    let p = emptyProfile()
    for (const e of POOL.filter(x => x.category === 'Nightlife').slice(0, 4)) p = applySignal(p, e, 'like')
    for (const e of POOL.filter(x => x.category === 'Outdoors').slice(0, 2)) p = applySignal(p, e, 'skip')
    const b = nextBatch(POOL, { profile: p, position: 1 }, 5, () => 0.99)
    const nightShare = b.filter(e => e.category === 'Nightlife').length / b.length
    expect(nightShare).toBeGreaterThanOrEqual(0.6)
    expect(b[0].category).toBe('Nightlife')
    expect(b[0]._feedReason).toMatch(/live music|cocktails|nightlife/i)
  })

  it('never shows three of one category in a row', () => {
    let p = emptyProfile()
    for (let i = 0; i < 6; i++) p = applySignal(p, POOL[0], 'like')
    const b = nextBatch(POOL, { profile: p, position: 1 }, 12, () => 0.99)
    for (let i = 2; i < b.length; i++) {
      expect(b[i].category === b[i - 1].category && b[i].category === b[i - 2].category).toBe(false)
    }
  })

  it('explores: once warmed up, some slots are "something new" from a less-engaged category', () => {
    let p = emptyProfile()
    for (let i = 0; i < 5; i++) p = applySignal(p, POOL.find(e => e.category === 'Nightlife'), 'like')
    const b = nextBatch(POOL, { profile: p, position: 0 }, 6, () => 0.99) // slot 5 is an explore slot
    const explored = b.filter(e => e._feedExplore)
    expect(explored.length).toBeGreaterThanOrEqual(1)
    expect(explored[0].category).not.toBe('Nightlife')
    expect(explored[0]._feedReason).toBe('Something new for you')
  })

  it('drops categories the visitor keeps rejecting, unless nothing else is left', () => {
    let p = emptyProfile()
    for (let i = 0; i < 3; i++) p = applySignal(p, POOL[0], 'hide')
    expect(nextBatch(POOL, { profile: p }, 10, () => 0.99).some(e => e.category === 'Food & Drink')).toBe(false)
    const onlyFood = POOL.filter(e => e.category === 'Food & Drink')
    expect(nextBatch(onlyFood, { profile: p }, 3, () => 0.99)).toHaveLength(3)
  })

  it('cold start ranks by the recommendation engine + quality', () => {
    const great = mk('great', 'Arts & Culture', [], { rating: 4.9, google_rating: 4.9, google_review_count: 9000 })
    const meh = mk('meh', 'Arts & Culture', [], { rating: 3.1, google_rating: 3.1, google_review_count: 4 })
    expect(rankScore(great, { profile: emptyProfile(), prefs: {} })).toBeGreaterThan(rankScore(meh, { profile: emptyProfile(), prefs: {} }))
    expect(nextBatch([meh, great], {}, 1, () => 0.99)[0].id).toBe('great')
  })

  it('uses quiz answers from the recommendation engine', () => {
    const quiz = { interests: ['outdoors'], budget: 100, travel_style: 'solo' }
    const out = mk('o', 'Outdoors'), night = mk('n', 'Nightlife')
    expect(baseScore(out, { quizAnswers: quiz })).toBeGreaterThan(baseScore(night, { quizAnswers: quiz }))
    expect(reasonFor(out, { profile: emptyProfile(), prefs: { quizAnswers: quiz } })).toBe('Matches your interests')
  })

  it('handles an exhausted pool', () => {
    expect(nextBatch(POOL.slice(0, 2), { seen: new Set(['food0', 'food1']) }, 4)).toEqual([])
  })
})

describe('session storage (this tab only)', () => {
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m } }

  it('round-trips the profile and seen ids, capped at 500', () => {
    const st = mem()
    const profile = applySignal(emptyProfile(), POOL[0], 'like')
    saveSession({ profile, seen: new Set(Array.from({ length: 600 }, (_, i) => i)) }, st)
    const back = loadSession(st)
    expect(back.profile).toEqual(profile)
    expect(back.seen).toHaveLength(500)
    clearSession(st)
    expect(st.m.has(FEED_SESSION_KEY)).toBe(false)
  })

  it('survives garbage or missing storage', () => {
    const st = mem(); st.setItem(FEED_SESSION_KEY, '{nope')
    expect(loadSession(st)).toEqual({ profile: emptyProfile(), seen: [] })
    expect(loadSession(undefined)).toEqual({ profile: emptyProfile(), seen: [] })
  })

  it('stores only derived weights and ids — no titles or text', () => {
    const st = mem()
    saveSession({ profile: applySignal(emptyProfile(), POOL[0], 'like'), seen: new Set(['food0']) }, st)
    expect(st.getItem(FEED_SESSION_KEY)).not.toMatch(/Food & Drink 0/)
  })
})
