/**
 * UI cleanup, part 1 (shared pieces):
 *  - navy is a Tailwind token, not a hex typed into class names
 *  - one SectionHeading for Home sections (no spaced-out all-caps eyebrows)
 *  - listing cards: at most 2 tag chips, no "+N" chip, no ✦/✨ glyphs on badges
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import tailwindConfig from '../../tailwind.config.js'
import { VIBE_TAG_SLUGS } from '../lib/vibeTags'

vi.mock('../hooks/useWishlist', () => ({
  useWishlist: () => ({ isSaved: () => false, toggleSave: vi.fn(), isSaving: false }),
}))

import ExperienceCard from '../components/cards/ExperienceCard'
import SectionHeading from '../components/ui/SectionHeading'

const SRC = join(process.cwd(), 'src')

function sourceFiles(dir = SRC) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'tests' ? [] : sourceFiles(p)
    return /\.(jsx?|tsx?|css)$/.test(name) ? [p] : []
  })
}

describe('navy colour token', () => {
  it('is defined in tailwind.config.js', () => {
    expect(tailwindConfig.theme.extend.colors.navy).toBe('#0D1B3E')
  })

  it('no class name hard-codes the navy hex (use text-navy / bg-navy)', () => {
    const offenders = sourceFiles().filter(f => /-\[#0D1B3E\]/i.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('SectionHeading', () => {
  it('renders a sentence-case label and an h2 title', () => {
    render(<SectionHeading label="Browse by interest" title="What lights you up?" />)
    const h = screen.getByRole('heading', { level: 2, name: 'What lights you up?' })
    expect(h.className).toContain('text-navy')
    const label = screen.getByText('Browse by interest')
    expect(label.className).not.toMatch(/uppercase|tracking-widest/)
    expect(label.className).toContain('text-blue-brand') // readable on white
  })

  it('dark tone: white title, gold label; as= changes the level', () => {
    render(<SectionHeading as="h3" tone="dark" label="For locals" title="Grow with Vtopia." />)
    expect(screen.getByRole('heading', { level: 3 }).className).toContain('text-white')
    expect(screen.getByText('For locals').className).toContain('text-gold-brand')
  })

  it('Home sections use it instead of all-caps eyebrows', () => {
    for (const f of ['pages/HomePage.jsx', 'components/home/WhatVtopiaDoes.jsx']) {
      const code = readFileSync(join(SRC, f), 'utf8')
      expect(code).toContain('<SectionHeading')
      expect(code, f).not.toMatch(/tracking-widest uppercase text-gold-brand/)
    }
  })
})

describe('ExperienceCard stays quiet', () => {
  const base = { id: 'e1', title: 'Joe’s KC', city: 'Kansas City', category: 'Food & Drink' }
  const renderCard = (exp, props = {}) =>
    render(<MemoryRouter><ExperienceCard experience={{ ...base, ...exp }} {...props} /></MemoryRouter>)

  it('shows at most 2 vibe-tag chips and no "+N" chip', () => {
    const { container } = renderCard({ vibe_tags: VIBE_TAG_SLUGS.slice(0, 5) })
    expect(container.querySelectorAll('[title]').length).toBeLessThanOrEqual(2)
    expect(container.textContent).not.toMatch(/\+\d/)
  })

  it('shows at most 2 tag highlights and no "+N more"', () => {
    const { container } = renderCard({ tags: ['cuisine:bbq', 'sport:bowling', 'tourism:museum', 'amenity:theatre'] })
    expect(screen.getByText('Bbq')).toBeInTheDocument()
    expect(screen.getByText('Bowling')).toBeInTheDocument()
    expect(screen.queryByText('Museum')).toBeNull()
    expect(container.textContent).not.toMatch(/more/)
  })

  it('badges are plain words, no ✦ or ✨', () => {
    const { container, unmount } = renderCard({ is_sponsored: true })
    expect(screen.getByText('Sponsored')).toBeInTheDocument()
    unmount()
    renderCard({ _score: 80 }, { showForYou: true })
    expect(screen.getByText('For you')).toBeInTheDocument()
    expect(container.textContent + document.body.textContent).not.toMatch(/[✦✨]/)
  })
})

describe('UI cleanup part 2: copy and icons', () => {
  const read = f => readFileSync(join(SRC, f), 'utf8')

  it('no Sparkles icon anywhere in the app (the stock "AI" glyph)', () => {
    const offenders = sourceFiles().filter(f => /\bSparkles\b/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })

  it('Home "How it works" has no emoji and no out-of-date globe line', () => {
    const home = read('pages/HomePage.jsx')
    const how = home.slice(home.indexOf('label="How it works"'), home.indexOf('<EmailCapture'))
    expect(how).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(how).not.toMatch(/globe shows your cities/)
  })

  it('the Browse header explanation lives on the Help page now', () => {
    expect(read('pages/BrowsePage.jsx')).not.toMatch(/Transparent pricing/)
    const help = read('pages/HelpPage.jsx')
    expect(help).toContain('Prices are per person unless noted.')
    expect(help).toMatch(/saved places sync across your devices/)
  })
})

describe('"Everything in one place" is compact on phones', () => {
  it('tiles are one row on phones: preview, tag and CTA text only from sm up', async () => {
    const { default: WhatVtopiaDoes } = await import('../components/home/WhatVtopiaDoes')
    render(<MemoryRouter><WhatVtopiaDoes /></MemoryRouter>)
    const tiles = screen.getAllByTestId('feature-tile')
    expect(tiles.length).toBeGreaterThan(0)
    for (const t of tiles) {
      expect(t.className).toMatch(/\bflex\b/)
      expect(t.className).toMatch(/\bsm:block\b/)
      const body = t.querySelector('p')
      expect(body.className).toContain('line-clamp-1')
    }
    // the hero tile's mini itinerary is hidden below sm
    const hero = tiles.find(t => t.textContent.includes('Your whole trip'))
    expect(hero.querySelector('.hidden.sm\\:block')).not.toBeNull()
    expect(hero.className).not.toMatch(/bg-gradient/)
    // partner tiles hide their description below sm
    for (const p of screen.getAllByTestId('partner-tile')) {
      expect(p.querySelector('p').className).toMatch(/\bhidden\b.*\bsm:block\b/)
    }
  })
})
