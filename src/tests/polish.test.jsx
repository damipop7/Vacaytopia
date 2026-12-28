/** Polish bugs from the 2026-12-23 walkthrough + itinerary picks showing blank cards. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import BrandMark from '../components/ui/BrandMark'
import { fetchTripPicks } from '../lib/tripPicks'
import { EXPERIENCE_COLUMNS } from '../hooks/useRecommendations'

const read = p => readFileSync(p, 'utf8')

describe('signup modal logo', () => {
  it('uses the light wordmark on the blue header, so the "v" shows', () => {
    expect(read('src/components/ui/SignUpGateModal.jsx')).toMatch(/<BrandMark variant="light"/)
    const { container } = render(<BrandMark variant="light" />)
    expect([...container.querySelectorAll('span')].find(s => s.textContent === 'v').className).toContain('text-white')
  })
})

describe('home globe', () => {
  const src = read('src/components/ui/VtopiaGlobe.jsx')
  it('stays hidden until it is turned to North America', () => {
    expect(src).toMatch(/ready \? 'opacity-100' : 'opacity-0'/)
    expect(src).toMatch(/pointOfView\(\{ lat: 35, lng: -95/)
  })
  it('loading circle is dark, not the near-white blue tint', () => {
    const loader = src.slice(src.indexOf('data-testid="globe-loading"'), src.indexOf('Loading globe'))
    expect(loader).not.toMatch(/bg-blue-tint/)
  })
})

describe('copy', () => {
  it('no "any city" or "Airbnb-style" wording', () => {
    for (const f of ['src/pages/HomePage.jsx', 'src/locales/en.js', 'src/pages/InterestsPage.jsx', 'src/pages/ProfilePage.jsx']) {
      expect(read(f), f).not.toMatch(/any city|Airbnb-style|Expedia-style/)
    }
  })
})

describe('itinerary "Top places" picks', () => {
  const rows = [
    { id: 'tiny', google_rating: 5, google_review_count: 50 },
    { id: 'big', google_rating: 4.8, google_review_count: 9000 },
    { id: 'mid', google_rating: 4.75, google_review_count: 3000 },
  ]
  const client = () => {
    const calls = []
    const q = new Proxy({}, { get: (_, m) => m === 'then'
      ? (res) => res({ data: rows, error: null })
      : (...a) => { calls.push([m, ...a]); return q } })
    return { from: () => q, calls }
  }
  it('selects full columns (rating, price, photo) and skips places with few reviews', async () => {
    const c = client()
    await fetchTripPicks(c, 'Kansas City', [])
    expect(c.calls).toContainEqual(['select', EXPERIENCE_COLUMNS])
    expect(c.calls).toContainEqual(['gte', 'google_review_count', 50])
  })
  it('ranks by the review-weighted rating', async () => {
    expect((await fetchTripPicks(client(), 'Kansas City', [])).map(r => r.id)).toEqual(['big', 'mid', 'tiny'])
  })
  it('both itinerary pages share one component, with honest copy', () => {
    for (const f of ['src/pages/ItineraryResults.jsx', 'src/pages/ItineraryView.jsx']) {
      expect(read(f)).not.toMatch(/function BookableExperiences/)
    }
    expect(read('src/components/itinerary/BookableExperiences.jsx')).not.toMatch(/Book directly through Vtopia|reserve your spot/)
  })
})
