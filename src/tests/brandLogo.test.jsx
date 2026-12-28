/** Logo D4a (chosen 2026-12-27): route mark in the UI, full mark only at large sizes, no Vite leftovers. */
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import VtopiaLogo from '../components/ui/VtopiaLogo'
import BrandMark from '../components/ui/BrandMark'
import { CompassMark } from '../components/ui/LogoMark'
import { FILES } from '../../scripts/brandAssets.mjs'

const read = p => readFileSync(p, 'utf8')

describe('logo components', () => {
  it('header logo is named "Vtopia" and uses the plain route mark (small sizes)', () => {
    for (const size of ['sm', 'md', 'lg']) {
      const { unmount } = render(<VtopiaLogo size={size} />)
      expect(screen.getByRole('img', { name: 'Vtopia' })).toBeInTheDocument()
      expect(screen.getByTestId('route-mark')).toBeInTheDocument()
      expect(screen.queryByTestId('compass-mark')).toBeNull()
      unmount()
    }
  })
  it('wordmark: Vtopia with a capital V (utopia + V for vacation), V blue (white on dark), topia gold, DM Sans bold', () => {
    const { container, rerender } = render(<BrandMark />)
    const v = () => [...container.querySelectorAll('span')].find(s => s.textContent === 'V')
    expect(v().className).toContain('text-blue-brand')
    expect([...container.querySelectorAll('span')].find(s => s.textContent === 'topia').className).toContain('text-gold-brand')
    expect(v().parentElement.className).toMatch(/font-sans font-bold/)
    rerender(<BrandMark variant="light" />)
    expect(v().className).toContain('text-white')
    expect(screen.getByRole('img', { name: 'Vtopia' })).toBeInTheDocument()
  })
  it('the full compass mark puts cut-outs in the background color on dark', () => {
    const { container } = render(<CompassMark tone="onDark" bg="#0D1B3E" />)
    expect(container.innerHTML).toContain('#0D1B3E')
    expect(container.innerHTML).toContain('#F5A623')
  })
})

describe('site icons', () => {
  it('favicon and committed assets match the generator (route on blue, named Vtopia)', () => {
    const lf = t => t.split(String.fromCharCode(13)).join('') // CRLF checkouts on Windows
    for (const [path, svg] of Object.entries(FILES)) expect(lf(read(path)), path).toBe(svg)
    const fav = read('public/favicon.svg')
    expect(fav).toContain('#034694')
    expect(fav).toContain('aria-label="Vtopia"')
    expect(fav).not.toMatch(/863bff|7e14ff/i) // Vite's purple bolt is gone
  })
  it('manifest and page point at the new icons', () => {
    const m = JSON.parse(read('public/site.webmanifest'))
    const srcs = m.icons.map(i => i.src)
    expect(srcs).toEqual(expect.arrayContaining(['/favicon.svg', '/icon-192.png', '/icon-512.png']))
    expect(read('index.html')).toContain('"logo": "https://www.vtopia.world/icon-512.png"')
    expect(read('index.html')).toContain('DM+Sans:wght@400;500;600;700')
  })
  it('no component still draws the old serif wordmark', () => {
    for (const f of ['src/components/ui/VtopiaLogo.jsx', 'src/components/ui/BrandMark.jsx']) {
      expect(read(f)).not.toMatch(/font-display/)
    }
  })
})

describe('the name is always written Vtopia', () => {
  // Utopia with a V for vacation: capital V in copy. Domains/handles (vtopia.world, @vtopia…) and code ids stay lowercase.
  it('no lowercase "vtopia" in user-facing page and component text', async () => {
    const { readdirSync } = await import('node:fs')
    const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'tests' ? [] : walk(`${d}/${e.name}`)) : [`${d}/${e.name}`])
    const bad = walk('src').filter(f => /\.(jsx|js)$/.test(f)).flatMap(f =>
      read(f).split('\n').map((l, i) => [f, i + 1, l]).filter(([, , l]) =>
        /\bvtopia\b/.test(l.replace(/vtopia\.world|@vtopia|vtopia[-_:]|[-_]vtopia|'vtopia'|"vtopia"|=vtopia/g, ''))))
    expect(bad.map(([f, n]) => `${f}:${n}`)).toEqual([])
  })
})

describe('logo D4a mark', () => {
  it('bottom stop is the suitcase (skyline replaced 2026-12-28)', () => {
    const mark = read('public/brand/vtopia-mark-on-white.svg')
    expect(mark).toContain('M14.7 18.5 V33 M25.3 18.5 V33') // suitcase straps
    expect(mark).not.toContain('width="5.8"') // skyline bars gone
    expect(read('src/components/ui/LogoMark.jsx')).toContain('suitcase at the bottom stop')
  })
  it('videos and the brand rules use the capital-V name', () => {
    expect(read('marketing/video/src/Video.tsx')).toMatch(/>V<\/span><span style=\{\{ color: GOLD \}\}>topia/)
    expect(read('CLAUDE.md')).toMatch(/The name is Vtopia/)
    expect(read('marketing/brain/voice.md')).toMatch(/always write \*\*Vtopia\*\*/)
  })
})

describe('the brand names no city (more cities are planned)', () => {
  const CITY = /Kansas City|\bKC\b/
  it('logo files, link preview generator and manifest are city-free', () => {
    for (const [path, svg] of Object.entries(FILES)) expect(svg, path).not.toMatch(CITY)
    expect(read('scripts/brandAssets.mjs')).not.toMatch(CITY)
    expect(read('public/site.webmanifest')).not.toMatch(CITY)
    expect(read('src/components/ui/LogoMark.jsx').replace(/replaced the KC skyline/, '')).not.toMatch(CITY)
  })
  it('page titles are city-free; descriptions only say where it is live ("Now in …")', () => {
    const html = read('index.html')
    for (const m of html.matchAll(/<title>([^<]*)<\/title>|(?:og|twitter):title" content="([^"]*)"/g)) expect(m[1] ?? m[2]).not.toMatch(CITY)
    for (const m of html.matchAll(/(?:name="description"|og:description|twitter:description)" content="([^"]*)"/g)) {
      expect(m[1].replace(/Now in Kansas City\.$/, '')).not.toMatch(CITY)
    }
  })
})
