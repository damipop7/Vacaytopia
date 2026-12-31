// Documentation guards: the visitor Help page, the Terms, and the repo docs
// (links resolve, no secrets, the name is spelled "Vtopia").
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

vi.mock('../store/authStore', () => ({ useAuthStore: () => ({ user: null, profile: null, signOut: vi.fn() }) }))
vi.mock('../hooks/useWishlist', () => ({ useWishlist: () => ({ savedIds: new Set() }) }))
vi.mock('../components/ui/LanguageSelector', () => ({ default: () => null }))
vi.mock('../components/layout/BottomNav', () => ({ default: () => null }))

import HelpPage from '../pages/HelpPage'
import TermsPage from '../pages/TermsPage'
import AppLayout from '../components/layout/AppLayout'

const ROOT = process.cwd()
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')
const page = el => render(<HelmetProvider><MemoryRouter>{el}</MemoryRouter></HelmetProvider>)

// Static route paths declared in App.jsx (":param" routes reduced to their prefix).
const ROUTES = [...read('src/App.jsx').matchAll(/path="([^"]+)"/g)].map(m => m[1])
const isRoute = to => ROUTES.some(r => r === to || (r.includes(':') && to.startsWith(r.split(':')[0])))

describe('Help page', () => {
  it('is routed at /help and linked from the footer', () => {
    expect(ROUTES).toContain('/help')
    render(<MemoryRouter><AppLayout /></MemoryRouter>)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/help')
  })

  it('answers the main visitor questions', () => {
    page(<HelpPage />)
    for (const h of ['Getting started', 'Finding places', 'Planning', 'Bookings', 'Your data', 'Businesses and guides']) {
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument()
    }
    expect(screen.getByText('Is Vtopia free?')).toBeInTheDocument()
    expect(screen.getByText('How do I download or delete my data?')).toBeInTheDocument()
  })

  it('only links to pages that exist', () => {
    const { container } = page(<HelpPage />)
    const hrefs = [...container.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href'))
    expect(hrefs.length).toBeGreaterThan(5)
    for (const h of hrefs) expect(isRoute(h), `${h} is not a route`).toBe(true)
  })

  it('stays honest: "Free" means free and searches are not stored', () => {
    const src = read('src/pages/HelpPage.jsx')
    expect(src).toMatch(/leave it blank instead of guessing/)
    expect(src).toMatch(/search text is not stored/i)
  })

  it('is in the sitemap', () => {
    expect(read('public/sitemap.xml')).toContain('https://www.vtopia.world/help')
  })
})

describe('Terms of Service', () => {
  it('covers listing information and AI features, with sequential numbering', () => {
    page(<TermsPage />)
    expect(screen.getByRole('heading', { name: /Listing Information/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /AI Features/ })).toBeInTheDocument()
    const nums = screen.getAllByRole('heading', { level: 2 }).map(h => parseInt(h.textContent, 10))
    expect(nums).toEqual(nums.map((_, i) => i + 1))
  })

  it('is not tied to "US cities" and is dated', () => {
    const src = read('src/pages/TermsPage.jsx')
    expect(src).not.toMatch(/US cities/)
    expect(src).toMatch(/Last updated: December 2026/)
  })
})

// ── Repo documentation ───────────────────────────────────────────────────────
function mdFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
    const rel = path.join(dir, e.name)
    if (e.isDirectory()) return mdFiles(rel)
    return e.name.endsWith('.md') ? [rel] : []
  })
}
const DOCS = [
  'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md',
  '.github/pull_request_template.md',
  ...mdFiles('docs'),
]

describe('repo docs', () => {
  it('has the standard set', () => {
    for (const f of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'LICENSE', 'CHANGELOG.md',
      'docs/README.md', 'docs/architecture.md', 'docs/development.md', 'docs/data-model.md',
      'docs/edge-functions.md', 'docs/operations/deployment.md', 'docs/operations/runbook.md',
      'docs/adr/README.md', 'docs/legal/data-inventory.md', 'docs/product/overview.md',
      'docs/partners/venues-and-guides.md']) {
      expect(fs.existsSync(path.join(ROOT, f)), f).toBe(true)
    }
  })

  it.each(DOCS)('%s: every relative link points at a real file', f => {
    const text = read(f).replace(/```[\s\S]*?```/g, '')
    const links = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1])
      .filter(l => !/^(https?:|mailto:|#)/.test(l))
    for (const l of links) {
      const target = path.resolve(ROOT, path.dirname(f), decodeURI(l.split('#')[0]))
      expect(fs.existsSync(target), `${f} → ${l}`).toBe(true)
    }
  })

  it.each(DOCS)('%s: contains no secrets', f => {
    const text = read(f)
    expect(text).not.toMatch(/sk_live_[A-Za-z0-9]{8,}|sk-ant-[A-Za-z0-9-]{8,}|whsec_[A-Za-z0-9]{8,}|re_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/)
  })

  it.each(DOCS)('%s: spells the name "Vtopia" outside code, domains and handles', f => {
    const prose = read(f)
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`]*`/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[\w.+-]*@?[\w-]*vtopia[\w-]*\.(world|com)\S*/gi, '')
      .replace(/@vtopia\w*/gi, '')
      .replace(/vtopia[-_][\w-]+/gi, '')
    expect(prose.match(/\b(vtopia|VTOPIA|VTopia)\b/g) ?? [], f).toEqual([])
  })
})

// Facts the review caught: the docs must match the code, not what we hoped it does
describe('docs match the code', () => {
  it('never promise that every migration can be re-run, and warn about 001', () => {
    const adr = read('docs/adr/0006-migrations-by-hand.md')
    expect(adr).toMatch(/Never run `001_initial_schema\.sql`/)
    expect(adr).not.toMatch(/each one is safe to run twice/)
    expect(read('docs/operations/deployment.md')).not.toMatch(/Migrations are written to be safe to re-run\./)
    expect(read('supabase/migrations/001_initial_schema.sql')).toMatch(/drop table if exists \w+\s+cascade/i)
  })

  it('name generate-itinerary as the AI function without a daily cap, while that is true', () => {
    const fn = read('supabase/functions/generate-itinerary/index.ts')
    if (!fn.includes('takeAiCall')) {
      expect(read('docs/adr/0005-ai-cost-limits.md')).toMatch(/generate-itinerary[\s\S]*no site-wide daily cap/)
    }
  })

  it('do not call CORS access control', () => {
    const doc = read('docs/edge-functions.md')
    expect(doc).not.toMatch(/only accepts browser calls/)
    expect(doc).toMatch(/CORS is not access control/)
  })

  it('list every profile role the database allows', () => {
    const roles = read('supabase/migrations/001_initial_schema.sql').match(/check \(role in \(([^)]+)\)\)/)[1]
    const doc = read('docs/data-model.md')
    for (const r of roles.match(/'(\w+)'/g).map(s => s.slice(1, -1))) expect(doc).toContain(`\`${r}\``)
  })

  it('the data inventory lists booking contact details and every vtopia_ storage key in src', () => {
    const inv = read('docs/legal/data-inventory.md')
    expect(inv).toMatch(/contact name, contact email/)
    const keys = new Set()
    const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => {
      const p = `${d}/${e.name}`
      if (e.isDirectory()) { if (e.name !== 'tests') walk(p) } else if (/\.(jsx?|tsx?)$/.test(e.name)) {
        for (const m of read(p).matchAll(/['"`](vtopia_[a-z_]+)['"`]/g)) keys.add(m[1])
      }
    })
    walk('src')
    const missing = [...keys].filter(k => !inv.includes(k))
    expect(missing).toEqual([])
  })

  it('partner docs only sell placements the site shows', () => {
    const browse = read('src/pages/BrowsePage.jsx') + read('src/pages/HomePage.jsx')
    if (!/is_sponsored|is_featured/.test(browse)) {
      const doc = read('docs/partners/venues-and-guides.md')
      expect(doc).not.toMatch(/\| \*\*\w+\*\* \|[^|]*(priority placement|spotlight|hero)/i)
    }
  })
})
