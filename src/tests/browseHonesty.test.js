/**
 * Bugs found while recording the 2026-12-25 videos:
 *  - "cheap date night" ranked a steakhouse: unpriced places passed the budget
 *  - Browse showed "0 experiences" while typing a sentence for the AI search
 *  - a hard-coded "Exclusive vtopia hotel rates / View Deal" card that did nothing
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { nlBudgetFit, rankNlResults, tierForBudget, EMPTY_NL_FILTERS } from '../lib/nlSearch'

const f = over => ({ ...EMPTY_NL_FILTERS, ...over })
const base = { price_per_person: 0, price_tier: null, google_price_level: null, experience_type: 'reservable', vibe_tags: [] }

describe('nlBudgetFit', () => {
  it('unpriced is unknown, not cheap', () => {
    expect(nlBudgetFit(base, 25)).toBe('unknown')
  })
  it('a $$$$ steakhouse with no price on file is over a 25-dollar budget', () => {
    expect(nlBudgetFit({ ...base, google_price_level: 4 }, 25)).toBe('over')
    expect(nlBudgetFit({ ...base, google_price_level: 2 }, 25)).toBe('fits')
  })
  it('real price, then menu range, decide when known', () => {
    expect(nlBudgetFit({ ...base, price_per_person: 30 }, 25)).toBe('over')
    expect(nlBudgetFit({ ...base, price_per_person: 12 }, 25)).toBe('fits')
    expect(nlBudgetFit({ ...base, google_price_level: 4, experience_menus: { price_min: 9, price_max: 40 } }, 25)).toBe('fits')
  })
  it('a free search only fits genuinely free places', () => {
    expect(nlBudgetFit(base, 0)).toBe('over')
    expect(nlBudgetFit({ ...base, experience_type: 'outdoor_free' }, 0)).toBe('fits')
  })
  it('no budget = everything fits; tiers map to budgets', () => {
    expect(nlBudgetFit({ ...base, google_price_level: 4 }, null)).toBe('fits')
    expect([10, 25, 60, 200].map(tierForBudget)).toEqual([1, 2, 3, 4])
  })
})

describe('rankNlResults with a budget', () => {
  const rows = [
    { ...base, title: '1587 Prime', google_price_level: 4, google_rating: 4.6, vibe_tags: ['date-night'] },
    { ...base, title: 'Unknown jazz bar', google_rating: 4.8, vibe_tags: ['date-night', 'live-music'] },
    { ...base, title: 'Cheap jazz club', google_price_level: 1, google_rating: 4.2, vibe_tags: ['date-night', 'live-music'] },
  ]
  it('drops places over budget and ranks known fits above unknowns', () => {
    const out = rankNlResults(rows, f({ max_price: 25, vibe_tags: ['date-night', 'live-music'] })).map(r => r.title)
    expect(out).toEqual(['Cheap jazz club', 'Unknown jazz bar'])
  })
  it('ties break on the Google rating', () => {
    const out = rankNlResults([{ ...base, title: 'a', google_rating: 4.1, google_review_count: 500 }, { ...base, title: 'b', google_rating: 4.9, google_review_count: 500 }], f({})).map(r => r.title)
    expect(out).toEqual(['b', 'a'])
  })
})

describe('Browse page', () => {
  const src = readFileSync('src/pages/BrowsePage.jsx', 'utf8')
  it('has no placeholder hotel deal', () => {
    expect(src).not.toMatch(/Exclusive vtopia hotel rates|View Deal|Stay close to the action/)
  })
  it('does not name-filter a sentence for the AI before Enter, and says to press Enter', () => {
    expect(src).toMatch(/const awaitingAi = !nl\.active && looksLikeNaturalLanguage\(search\)/)
    expect(src).toMatch(/awaitingAi \|\|/)
    expect(src).toMatch(/Press Enter to search with AI/)
  })
})
