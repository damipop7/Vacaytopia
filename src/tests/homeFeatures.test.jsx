/** Homepage "Everything in one place": every Vtopia function, linked to a real route, with honest stats. */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import WhatVtopiaDoes from '../components/home/WhatVtopiaDoes'
import { TRAVELER_FEATURES, PARTNER_FEATURES, HERO_STATS } from '../components/home/features'

const routes = [...readFileSync('src/App.jsx', 'utf8').matchAll(/path="([^"]+)"/g)].map(m => m[1])

describe('WhatVtopiaDoes', () => {
  it('shows every traveler and partner feature as a link', () => {
    render(<MemoryRouter><WhatVtopiaDoes /></MemoryRouter>)
    expect(screen.getAllByTestId('feature-tile')).toHaveLength(TRAVELER_FEATURES.length)
    expect(screen.getAllByTestId('partner-tile')).toHaveLength(PARTNER_FEATURES.length)
    expect(screen.getByRole('link', { name: /whole trip, planned/i })).toHaveAttribute('href', '/itinerary')
    expect(screen.getByRole('link', { name: /local guide/i })).toHaveAttribute('href', '/become-a-guide')
  })
  it('covers each role Vtopia plays', () => {
    const ids = [...TRAVELER_FEATURES, ...PARTNER_FEATURES].map(f => f.id)
    expect(ids).toEqual(expect.arrayContaining(['itinerary', 'search', 'menus', 'open', 'concierge', 'groups', 'feed', 'book', 'guide', 'list', 'advertise']))
  })
  it('every link goes to a route that exists', () => {
    for (const f of [...TRAVELER_FEATURES, ...PARTNER_FEATURES]) {
      expect(routes, f.to).toContain(f.to.split('?')[0])
    }
  })
  it('bento grid has no gaps on desktop (4 columns; hero = 4 cells, wide = 2)', () => {
    expect(TRAVELER_FEATURES.filter(f => f.size === 'hero')).toHaveLength(1)
    const cells = TRAVELER_FEATURES.reduce((n, f) => n + (f.size === 'hero' ? 4 : f.size === 'wide' ? 2 : 1), 0)
    expect(cells % 4).toBe(0)
  })
})

describe('homepage stats are honest', () => {
  it('no made-up traveler, city or satisfaction numbers', () => {
    const home = readFileSync('src/pages/HomePage.jsx', 'utf8')
    expect(home).not.toMatch(/18K\+|98%|2,400\+|'5','Cities'/)
    expect(HERO_STATS.map(([, l]) => l)).not.toContain('Travelers')
  })
})
