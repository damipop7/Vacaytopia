import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  sanitizeNlFilters, parseQueryLocally, applyNlFilters, nlOrExpression, rankNlResults,
  describeNlFilters, looksLikeNaturalLanguage, cleanKeyword, isEmptyNlFilters,
  NL_CATEGORIES, EMPTY_NL_FILTERS,
} from '../lib/nlSearch'
import { VIBE_TAGS } from '../lib/vibeTags'
import { interpretQuery, fetchNlResults } from '../hooks/useNaturalSearch'

const f = (over = {}) => ({ ...EMPTY_NL_FILTERS, ...over })

describe('looksLikeNaturalLanguage', () => {
  it('treats 3+ words as a sentence, shorter input as a name lookup', () => {
    expect(looksLikeNaturalLanguage('Joe’s')).toBe(false)
    expect(looksLikeNaturalLanguage('arthur bryants')).toBe(false)
    expect(looksLikeNaturalLanguage('cheap date night')).toBe(true)
    expect(looksLikeNaturalLanguage('   ')).toBe(false)
  })
})

describe('sanitizeNlFilters', () => {
  it('whitelists categories and vibe tags, drops unknowns and duplicates', () => {
    const out = sanitizeNlFilters({
      categories: ['Nightlife', 'Casinos', 'Nightlife'],
      vibe_tags: ['date-night', '#Live-Music', 'made-up', 'date-night'],
    })
    expect(out.categories).toEqual(['Nightlife'])
    expect(out.vibe_tags).toEqual(['date-night', 'live-music'])
  })

  it('clamps price to 0–500 and rejects junk', () => {
    expect(sanitizeNlFilters({ max_price: 30.4 }).max_price).toBe(30)
    expect(sanitizeNlFilters({ max_price: 9999 }).max_price).toBe(500)
    expect(sanitizeNlFilters({ max_price: -5 }).max_price).toBeNull()
    expect(sanitizeNlFilters({ max_price: '20' }).max_price).toBeNull()
    expect(sanitizeNlFilters({ max_price: 0 }).max_price).toBe(0)
  })

  it('strips PostgREST syntax from keywords and caps the count', () => {
    const out = sanitizeNlFilters({ keywords: ['tacos),id.eq.(1', 'Jazz!', 'x', 'axe', 'pho', 'ramen'] })
    expect(out.keywords).toEqual(['tacos id eq 1', 'jazz', 'axe'])
    for (const k of out.keywords) expect(k).not.toMatch(/[(),.*]/)
  })

  it('only accepts open_now === true and survives non-object input', () => {
    expect(sanitizeNlFilters({ open_now: 'yes' }).open_now).toBe(false)
    expect(sanitizeNlFilters(null)).toEqual(EMPTY_NL_FILTERS)
    expect(sanitizeNlFilters('nope')).toEqual(EMPTY_NL_FILTERS)
  })

  it('strips angle brackets from the summary and limits length', () => {
    const out = sanitizeNlFilters({ summary: '<b>hi</b>' + 'x'.repeat(300) })
    expect(out.summary).not.toMatch(/[<>]/)
    expect(out.summary.length).toBeLessThanOrEqual(120)
  })
})

describe('cleanKeyword', () => {
  it('lowercases and keeps letters, digits, apostrophes, hyphens', () => {
    expect(cleanKeyword("Joe's BBQ*")).toBe("joe's bbq")
    expect(cleanKeyword(42)).toBe('')
  })
})

describe('parseQueryLocally (fallback when AI is unavailable)', () => {
  it('reads tags, price and category from a typical query', () => {
    const out = parseQueryLocally('cheap date night with live music under $30')
    expect(out.vibe_tags).toEqual(expect.arrayContaining(['date-night', 'live-music']))
    expect(out.max_price).toBe(30)
  })

  it('maps "free" to price 0 plus the free tag', () => {
    const out = parseQueryLocally('free things to do with kids')
    expect(out.max_price).toBe(0)
    expect(out.vibe_tags).toEqual(expect.arrayContaining(['free', 'family-friendly']))
  })

  it('"cheap" with no number means $25', () => {
    expect(parseQueryLocally('cheap bbq lunch').max_price).toBe(25)
  })

  it('detects open now and categories', () => {
    const out = parseQueryLocally('museums open now')
    expect(out.open_now).toBe(true)
    expect(out.categories).toEqual(['Arts & Culture'])
  })

  it('keeps uncovered words as keywords — specific foods included', () => {
    expect(parseQueryLocally('best tacos in westport').keywords).toEqual(['tacos', 'westport'])
  })

  it('drops filler and generic category words from keywords', () => {
    expect(parseQueryLocally('bbq for a big group').keywords).toEqual([])
    expect(parseQueryLocally('museums and parks to visit').keywords).toEqual([])
  })

  it('returns empty filters for gibberish rather than throwing', () => {
    expect(() => parseQueryLocally('!!!')).not.toThrow()
    expect(isEmptyNlFilters(parseQueryLocally('!!!'))).toBe(true)
  })
})

describe('nlOrExpression / applyNlFilters', () => {
  it('ORs vibe tags (array overlap) with keyword ilikes', () => {
    expect(nlOrExpression(f({ vibe_tags: ['date-night', 'live-music'], keywords: ['jazz'] })))
      .toBe('vibe_tags.ov.{date-night,live-music},title.ilike.*jazz*,description.ilike.*jazz*')
  })

  it('returns empty string when there are no soft signals', () => {
    expect(nlOrExpression(f())).toBe('')
  })

  it('ANDs category and price, ORs the rest, then limits', () => {
    const calls = []
    const q = {
      in:    (...a) => (calls.push(['in', ...a]), q),
      lte:   (...a) => (calls.push(['lte', ...a]), q),
      or:    (...a) => (calls.push(['or', ...a]), q),
      limit: (...a) => (calls.push(['limit', ...a]), q),
    }
    applyNlFilters(q, f({ categories: ['Nightlife'], max_price: 40, vibe_tags: ['cocktails'] }))
    expect(calls).toEqual([
      ['in', 'category', ['Nightlife']],
      ['lte', 'price_per_person', 40],
      ['or', 'vibe_tags.ov.{cocktails}'],
      ['limit', 300],
    ])
  })

  it('skips or() entirely when there are no tags/keywords', () => {
    const calls = []
    const q = { in: () => q, lte: () => q, or: () => (calls.push('or'), q), limit: () => q }
    applyNlFilters(q, f({ max_price: 0 }))
    expect(calls).toEqual([])
  })
})

describe('rankNlResults', () => {
  it('puts full tag matches first, then keyword-in-title, then rating', () => {
    const rows = [
      { id: 'a', title: 'Quiet Cafe', vibe_tags: ['chill'], rating: 4.9, review_count: 1000 },
      { id: 'b', title: 'Jazz Club', vibe_tags: ['date-night', 'live-music'], rating: 4.1, review_count: 1000 },
      { id: 'c', title: 'Blue Room Jazz', vibe_tags: ['live-music'], rating: 4.5, review_count: 1000 },
      { id: 'd', title: 'Supper', vibe_tags: ['date-night'], rating: 4.8, review_count: 1000 },
    ]
    const ranked = rankNlResults(rows, f({ vibe_tags: ['date-night', 'live-music'], keywords: ['jazz'] }))
    expect(ranked.map(r => r.id)).toEqual(['b', 'c', 'd', 'a'])
    expect(rankNlResults(rows, f({ vibe_tags: ['date-night'] }), 2).map(r => r.id)).toEqual(['d', 'b'])
    expect(ranked[0]._nlScore).toBeGreaterThan(ranked[1]._nlScore)
  })
})

describe('describeNlFilters', () => {
  it('builds readable chips without duplicating Free', () => {
    expect(describeNlFilters(f({ vibe_tags: ['free', 'date-night'], max_price: 0, open_now: true })))
      .toEqual(['Date night', 'Free', 'Open now'])
    expect(describeNlFilters(f({ categories: ['Nightlife'], max_price: 30, keywords: ['jazz'] })))
      .toEqual(['Nightlife', 'Under $30', '"jazz"'])
  })
})

describe('edge-function vocabulary stays in sync', () => {
  const edge = readFileSync('supabase/functions/_shared/searchVocab.ts', 'utf8')

  it('has every vibe tag with the same meaning, and nothing extra', () => {
    const pairs = [...edge.matchAll(/\["([a-z-]+)", "([^"]*)"\]/g)].map(m => [m[1], m[2]])
    expect(pairs).toEqual(VIBE_TAGS.map(t => [t.slug, t.meaning]))
  })

  it('has the same categories', () => {
    for (const c of NL_CATEGORIES) expect(edge).toContain(`"${c}"`)
  })

  it('nl-search never logs the query text', () => {
    const fn = readFileSync('supabase/functions/nl-search/index.ts', 'utf8')
    expect(fn).not.toMatch(/console\.\w+\([^)]*\b(query|clean)\b/)
    expect(fn).not.toMatch(/\.from\(/) // no DB access, so nothing is stored
  })
})

describe('interpretQuery', () => {
  it('uses sanitized AI filters when the function answers', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { filters: { vibe_tags: ['bbq', 'bogus'], max_price: 20 } }, error: null })
    const out = await interpretQuery('cheap bbq somewhere', invoke)
    expect(out.source).toBe('ai')
    expect(out.filters.vibe_tags).toEqual(['bbq'])
    expect(invoke).toHaveBeenCalledWith({ query: 'cheap bbq somewhere' })
  })

  it('falls back to the local parser on error', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: null, error: new Error('502') })
    const out = await interpretQuery('free stuff for kids', invoke)
    expect(out.source).toBe('local')
    expect(out.filters.max_price).toBe(0)
  })

  it('falls back when the AI returns empty filters or throws', async () => {
    expect((await interpretQuery('brunch with a patio', vi.fn().mockResolvedValue({ data: { filters: {} } }))).source).toBe('local')
    expect((await interpretQuery('brunch with a patio', vi.fn().mockRejectedValue(new Error('offline')))).source).toBe('local')
  })

  it('truncates very long queries before sending', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: null, error: new Error('x') })
    await interpretQuery('a'.repeat(1000), invoke)
    expect(invoke.mock.calls[0][0].query.length).toBe(200)
  })
})

describe('fetchNlResults', () => {
  it('queries active listings in the city with the filters and ranks them', async () => {
    const calls = []
    const rows = [
      { id: 1, title: 'A', vibe_tags: [], rating: 5 },
      { id: 2, title: 'B', vibe_tags: ['bbq'], rating: 3 },
    ]
    const builder = {
      select: (...a) => (calls.push(['select', ...a]), builder),
      eq:     (...a) => (calls.push(['eq', ...a]), builder),
      in:     () => builder,
      lte:    () => builder,
      or:     (...a) => (calls.push(['or', ...a]), builder),
      limit:  () => Promise.resolve({ data: rows, error: null }),
    }
    const client = { from: (t) => (calls.push(['from', t]), builder) }
    const out = await fetchNlResults(f({ vibe_tags: ['bbq'] }), 'Kansas City', client)
    expect(calls).toEqual(expect.arrayContaining([
      ['from', 'experiences'], ['eq', 'is_active', true], ['eq', 'city', 'Kansas City'], ['or', 'vibe_tags.ov.{bbq}'],
    ]))
    expect(out.map(r => r.id)).toEqual([2, 1])
  })

  it('throws on a database error', async () => {
    const builder = { select: () => builder, eq: () => builder, or: () => builder, limit: () => Promise.resolve({ data: null, error: new Error('db') }) }
    await expect(fetchNlResults(f({ vibe_tags: ['bbq'] }), 'Kansas City', { from: () => builder })).rejects.toThrow('db')
  })
})
