/**
 * Vibe tags: vocabulary, deterministic rules, AI output cleanup, and the
 * privacy guarantee that only derived fields are written to the database.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import {
  VIBE_TAGS, VIBE_TAG_SLUGS, isVibeTag, normalizeVibeTags, topVibeTags,
  hasAllVibeTags, popularVibeTags, vibeTagHashtag, vibeTagLabel,
} from '../lib/vibeTags'
import {
  tagsFromPlace, tagsFromListing, closesLate, mergeVibeTags, rankRuleTags,
  sanitizeAiResult, buildTagRow, TAG_ROW_COLUMNS, buildExportRecord, parseImportResults,
} from '../lib/vibeTagRules'

describe('vocabulary', () => {
  it('has unique, url-safe slugs with labels and meanings', () => {
    expect(new Set(VIBE_TAG_SLUGS).size).toBe(VIBE_TAG_SLUGS.length)
    for (const t of VIBE_TAGS) {
      expect(t.slug).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(t.label.length).toBeGreaterThan(0)
      expect(t.meaning.length).toBeGreaterThan(5)
    }
  })

  it('includes the tags the product asked for', () => {
    for (const s of ['free', 'drinks', 'date-night', 'hidden-gem', 'live-music', 'bbq']) {
      expect(isVibeTag(s), s).toBe(true)
    }
  })

  it('normalizes: strips #, lowercases, drops unknown + duplicates, keeps order', () => {
    expect(normalizeVibeTags(['#Drinks', 'free', 'drinks', 'not-a-tag', 42, ' bbq '])).toEqual(['drinks', 'free', 'bbq'])
    expect(normalizeVibeTags(null)).toEqual([])
  })

  it('topVibeTags returns the first n', () => {
    expect(topVibeTags(['bbq', 'free', 'drinks', 'chill'], 3)).toEqual(['bbq', 'free', 'drinks'])
  })

  it('hasAllVibeTags is an AND filter', () => {
    const e = { vibe_tags: ['free', 'outdoors', 'scenic-walk'] }
    expect(hasAllVibeTags(e, [])).toBe(true)
    expect(hasAllVibeTags(e, ['free', 'outdoors'])).toBe(true)
    expect(hasAllVibeTags(e, ['free', 'drinks'])).toBe(false)
    expect(hasAllVibeTags(null, ['free'])).toBe(false)
  })

  it('popularVibeTags ranks by frequency', () => {
    const list = [{ vibe_tags: ['drinks', 'free'] }, { vibe_tags: ['drinks'] }, { vibe_tags: ['bbq', 'drinks', 'free'] }, {}]
    expect(popularVibeTags(list, 2)).toEqual(['drinks', 'free'])
  })

  it('formats hashtags and labels', () => {
    expect(vibeTagHashtag('date-night')).toBe('#date-night')
    expect(vibeTagLabel('date-night')).toBe('Date night')
  })
})

describe('rules from Google attributes', () => {
  it('maps booleans to tags', () => {
    const tags = tagsFromPlace({
      servesCocktails: true, outdoorSeating: true, liveMusic: true, goodForGroups: true,
      allowsDogs: false, accessibilityOptions: { wheelchairAccessibleEntrance: true },
    })
    expect(tags).toEqual(expect.arrayContaining(['cocktails', 'drinks', 'outdoor-seating', 'live-music', 'group-friendly', 'accessible']))
    expect(tags).not.toContain('dog-friendly')
  })

  it('price levels: FREE → free; cheap-eats only for Food & Drink; very expensive → splurge', () => {
    expect(tagsFromPlace({ priceLevel: 'PRICE_LEVEL_FREE' })).toContain('free')
    expect(tagsFromPlace({ priceLevel: 'PRICE_LEVEL_INEXPENSIVE' }, { category: 'Food & Drink' })).toContain('cheap-eats')
    expect(tagsFromPlace({ priceLevel: 'PRICE_LEVEL_INEXPENSIVE' }, { category: 'Outdoors' })).not.toContain('cheap-eats')
    expect(tagsFromPlace({ priceLevel: 'PRICE_LEVEL_VERY_EXPENSIVE' })).toContain('splurge')
  })

  it('open-late: closing at 11pm+ or after midnight, not early-morning openers', () => {
    expect(closesLate({ periods: [{ open: { day: 5, hour: 17 }, close: { day: 5, hour: 23 } }] })).toBe(true)
    expect(closesLate({ periods: [{ open: { day: 5, hour: 20 }, close: { day: 6, hour: 2 } }] })).toBe(true)
    expect(closesLate({ periods: [{ open: { day: 1, hour: 7 }, close: { day: 1, hour: 15 } }] })).toBe(false)
    expect(closesLate(undefined)).toBe(false)
  })

  it('returns nothing without place data', () => {
    expect(tagsFromPlace(null)).toEqual([])
  })
})

describe('rules from listing data', () => {
  it('free comes from the curated experience_type, never from price 0', () => {
    expect(tagsFromListing({ experience_type: 'outdoor_free' })).toContain('free')
    expect(tagsFromListing({ experience_type: 'cultural_free' })).toContain('free')
    // price_per_person 0 means "unknown" in this dataset — not a signal at all
    expect(tagsFromListing({ experience_type: 'food_walkup', price_per_person: 0 })).not.toContain('free')
  })

  it('maps experience types and OSM cuisine tags', () => {
    expect(tagsFromListing({ experience_type: 'food_walkup' })).toContain('walk-in')
    expect(tagsFromListing({ experience_type: 'restaurant_reserve' })).toContain('reservations')
    expect(tagsFromListing({ category: 'Outdoors' })).toContain('outdoors')
    expect(tagsFromListing({ tags: ['cuisine:barbecue', 'cuisine:brewery', 'cuisine:ice_cream'] }))
      .toEqual(expect.arrayContaining(['bbq', 'craft-beer', 'drinks', 'sweet-treats']))
  })
})

describe('merging', () => {
  it('AI tags first (most defining), then rule facts, deduped and capped', () => {
    expect(mergeVibeTags(['date-night', 'cocktails'], ['cocktails', 'drinks', 'reservations'])).toEqual(
      ['date-night', 'cocktails', 'drinks', 'reservations'])
    const many = VIBE_TAG_SLUGS.slice(0, 20)
    expect(mergeVibeTags(many, [])).toHaveLength(12)
  })
})

describe('rankRuleTags', () => {
  it('puts distinctive tags before generic ones, stable otherwise', () => {
    expect(rankRuleTags(['reservations', 'bbq', 'family-friendly', 'outdoor-seating', 'drinks']))
      .toEqual(['bbq', 'outdoor-seating', 'drinks', 'family-friendly', 'reservations'])
  })
  it('coffee/dessert booleans no longer tag every restaurant', () => {
    expect(tagsFromPlace({ servesCoffee: true, servesDessert: true })).toEqual([])
  })
})

describe('sanitizeAiResult', () => {
  it('clamps sentiment, drops unknown tags, cleans phrases', () => {
    const out = sanitizeAiResult({
      tags: ['date-night', 'made-up-tag', 'views'],
      sentiment_score: 1.7,
      sentiment_label: 'positive',
      summary: '  A "cozy" rooftop bar   with skyline views. ',
      highlights: ['"skyline views"', 'craft cocktails', 'x'.repeat(80), 'friendly staff', 'extra'],
      watchouts: ['pricey drinks', 'busy weekends', 'third'],
    }, 5)
    expect(out.tags).toEqual(['date-night', 'views'])
    expect(out.sentiment_score).toBe(1)
    expect(out.summary).toBe('A cozy rooftop bar with skyline views.')
    expect(out.highlights).toEqual(['skyline views', 'craft cocktails', 'friendly staff'])
    expect(out.watchouts).toHaveLength(2)
  })

  it('no reviews → no sentiment, whatever the model claims', () => {
    const out = sanitizeAiResult({ sentiment_score: 0.9, sentiment_label: 'positive' }, 0)
    expect(out.sentiment_score).toBeNull()
    expect(out.sentiment_label).toBe('unknown')
  })

  it('rejects an invalid label', () => {
    expect(sanitizeAiResult({ sentiment_label: 'ecstatic' }, 3).sentiment_label).toBe('unknown')
  })
})

describe('parseImportResults', () => {
  const id = '53edd177-6408-4a6b-b960-25b89e6a0fdc'
  it('validates ids and sanitizes each result', () => {
    const [r] = parseImportResults([{ id, review_count: 5, tags: ['date-night', 'nope'], sentiment_score: 0.8, sentiment_label: 'positive', summary: 'Cozy.' }])
    expect(r.id).toBe(id)
    expect(r.reviewCount).toBe(5)
    expect(r.ai.tags).toEqual(['date-night'])
  })
  it('rejects bad input', () => {
    expect(() => parseImportResults({})).toThrow(/array/)
    expect(() => parseImportResults([{ id: 'not-a-uuid' }])).toThrow(/invalid id/)
  })
  it('missing review_count means no sentiment', () => {
    const [r] = parseImportResults([{ id, sentiment_label: 'positive', sentiment_score: 1 }])
    expect(r.ai.sentiment_label).toBe('unknown')
    expect(r.ai.sentiment_score).toBeNull()
  })
})

describe('privacy: only derived fields reach the database', () => {
  it('buildTagRow writes exactly the whitelisted columns', () => {
    const ai = sanitizeAiResult({ tags: ['bbq'], sentiment_score: 0.8, sentiment_label: 'positive', summary: 'Smoky KC staple.' }, 5)
    const row = buildTagRow({ ai, ruleTags: ['walk-in'], reviewCount: 5, sources: ['listing', 'google_reviews', 'claude', 'claude'], now: new Date('2026-12-20T00:00:00Z') })
    expect(Object.keys(row).sort()).toEqual([...TAG_ROW_COLUMNS].sort())
    expect(row.vibe_tags).toEqual(['bbq', 'walk-in'])
    expect(row.tag_sources).toEqual(['listing', 'google_reviews', 'claude'])
    expect(row.tags_updated_at).toBe('2026-12-20T00:00:00.000Z')
  })

  it('the tagging script writes only buildTagRow() output and never stores or logs review text', () => {
    const src = readFileSync(resolve(process.cwd(), 'scripts/tagExperiences.ts'), 'utf8')
    const updates = [...src.matchAll(/\.update\(([^)]*)\)/g)].map(m => m[1].trim())
    expect(updates.length).toBeGreaterThan(0)
    expect(updates.every(u => u === 'row')).toBe(true)
    expect(src).toMatch(/const row = buildTagRow\(/)
    // review text only flows into the prompt, never into console output
    expect(src).not.toMatch(/console\.(log|warn|error)\([^)]*reviews/)
    expect(src).not.toMatch(/authorAttribution/)
  })

  it('the script refuses to run without an explicit size (no accidental full paid run)', () => {
    const src = readFileSync(resolve(process.cwd(), 'scripts/tagExperiences.ts'), 'utf8')
    expect(src).toMatch(/if \(!ALL && !LIMIT && !IDS\) fail\(/)
    expect(src).toMatch(/const WRITE\s+= flag\('write'\)/)
  })

  it('stays inside Google free monthly allowance unless --allow-paid', () => {
    const src = readFileSync(resolve(process.cwd(), 'scripts/tagExperiences.ts'), 'utf8')
    expect(src).toMatch(/GOOGLE_FREE_MONTHLY = 1000/)
    expect(src).toMatch(/googleCalls > GOOGLE_FREE_MONTHLY && !ALLOW_PAID/)
    // free AI path is the default
    expect(src).toMatch(/opt\('ai'\) \?\? 'none'/)
  })

  it('export records drop reviewer names/photos and keep only rating + text', () => {
    const rec = buildExportRecord(
      { id: 'x', title: 'Spot', category: 'Nightlife', description: 'd'.repeat(900), google_rating: 4.6 },
      { reviews: [
        { rating: 5, text: { text: '  Great   cocktails ' }, authorAttribution: { displayName: 'Jane Doe', photoUri: 'p' }, originalText: { text: 'x' } },
        { rating: 3, text: { text: '' } },
      ] },
      ['drinks'],
    )
    expect(rec.reviews).toEqual([{ rating: 5, text: 'Great cocktails' }])
    expect(JSON.stringify(rec)).not.toMatch(/Jane Doe|authorAttribution|photoUri/)
    expect(rec.description).toHaveLength(600)
  })

  it('.tagging/ batch files are git-ignored', () => {
    const gi = readFileSync(resolve(process.cwd(), '.gitignore'), 'utf8')
    expect(gi).toMatch(/^\.tagging\/$/m)
  })

  it('migration 032 stores no review text columns', () => {
    const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/032_vibe_tags.sql'), 'utf8')
      .split('\n').filter(l => !l.trim().startsWith('--')).join('\n') // ignore comments
    expect(sql).not.toMatch(/review_text|reviewer|author/i)
    expect(sql).toMatch(/vibe_tags\s+TEXT\[\]/)
  })
})

describe('VibeTagChips', async () => {
  const { render, screen, fireEvent } = await import('@testing-library/react')
  const React = (await import('react')).default
  const { default: VibeTagChips } = await import('../components/ui/VibeTagChips')

  it('renders hashtags, caps with +N, ignores unknown tags', () => {
    render(React.createElement(VibeTagChips, { tags: ['bbq', 'free', 'bogus', 'drinks', 'chill'], max: 2 }))
    expect(screen.getByText('#bbq')).toBeInTheDocument()
    expect(screen.getByText('#free')).toBeInTheDocument()
    expect(screen.queryByText('#drinks')).toBeNull()
    expect(screen.queryByText('#bogus')).toBeNull()
    expect(screen.getByText('+2')).toBeInTheDocument()
  })

  it('renders nothing for no tags', () => {
    const { container } = render(React.createElement(VibeTagChips, { tags: [] }))
    expect(container).toBeEmptyDOMElement()
  })

  it('acts as a filter toggle when onToggle is given', () => {
    const toggled = []
    render(React.createElement(VibeTagChips, { tags: ['free', 'drinks'], selected: ['free'], onToggle: s => toggled.push(s) }))
    expect(screen.getByRole('button', { name: '#free' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: '#drinks' }))
    expect(toggled).toEqual(['drinks'])
  })
})
