/**
 * Load-performance guards.
 *
 * Rolldown's chunk groups pull in their dependencies, so React used to land in
 * vendor-globe (and react-dom in vendor-map): index.html then preloaded the 3D
 * globe and Leaflet on every page, 708 KB gzipped before anything could render.
 * This builds the app for real and checks what the first page load pulls in.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { build } from 'vite'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import process from 'node:process'

const ROOT = process.cwd()
const HEAVY = ['vendor-globe', 'vendor-maplibre', 'vendor-map', 'vendor-stripe']
// Initial JS + CSS, gzipped. ~166 KB after the fix; was 708 KB.
const INITIAL_BUDGET_KB = 250

let outDir, html, assets

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'vtopia-build-'))
  await build({
    root: ROOT,
    logLevel: 'silent',
    build: { outDir, emptyOutDir: true },
  })
  html = readFileSync(join(outDir, 'index.html'), 'utf8')
  assets = readdirSync(join(outDir, 'assets'))
}, 180_000)

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true })
})

const initialFiles = () => [...html.matchAll(/(?:href|src)="\/assets\/([^"]+\.(?:js|css))"/g)].map(m => m[1])

describe('production build: first page load', () => {
  it('does not preload the globe, maplibre, leaflet or stripe', () => {
    const initial = initialFiles()
    expect(initial.length).toBeGreaterThan(0)
    for (const heavy of HEAVY) {
      expect(initial.filter(f => f.startsWith(heavy))).toEqual([])
    }
  })

  it('React lives in vendor-react, not inside an optional chunk', () => {
    const reactChunk = assets.find(f => /^vendor-react-.*\.js$/.test(f))
    expect(reactChunk).toBeTruthy()
    expect(readFileSync(join(outDir, 'assets', reactChunk), 'utf8')).toContain('react.transitional.element')

    for (const heavy of HEAVY) {
      for (const f of assets.filter(a => a.startsWith(heavy) && a.endsWith('.js'))) {
        expect(readFileSync(join(outDir, 'assets', f), 'utf8'), f).not.toContain('react.transitional.element')
      }
    }
  })

  it('only the booking page imports the Stripe chunk (loading it injects js.stripe.com)', () => {
    const importers = assets
      .filter(f => f.endsWith('.js') && !f.startsWith('vendor-stripe'))
      .filter(f => /from"\.\/vendor-stripe-/.test(readFileSync(join(outDir, 'assets', f), 'utf8')))
    expect(importers.map(f => f.replace(/-[\w-]+\.js$/, ''))).toEqual(['BookingPage'])
  })

  it('the home page does not pull in Formspree/Stripe for the newsletter form', () => {
    const home = assets.find(f => /^HomePage-.*\.js$/.test(f))
    const src = readFileSync(join(outDir, 'assets', home), 'utf8')
    expect(src).not.toMatch(/vendor-stripe|js\.stripe\.com/)
  })

  it(`keeps initial JS + CSS under ${INITIAL_BUDGET_KB} KB gzipped`, () => {
    const bytes = initialFiles()
      .reduce((sum, f) => sum + gzipSync(readFileSync(join(outDir, 'assets', f))).length, 0)
    expect(Math.round(bytes / 1024)).toBeLessThan(INITIAL_BUDGET_KB)
  })

  it('loads Google Fonts without blocking first paint', () => {
    const blocking = [...html.matchAll(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/g)]
      .map(m => m[0])
      .filter(tag => /rel="stylesheet"/.test(tag) && !/media="print"/.test(tag))
    // the only plain stylesheet link allowed is the <noscript> fallback
    const noscript = html.match(/<noscript>[\s\S]*?<\/noscript>/g)?.join('') ?? ''
    expect(blocking.filter(tag => !noscript.includes(tag))).toEqual([])
  })

  it('ships the earth texture as a small WebP', () => {
    const tex = assets.filter(f => f.startsWith('earth-blue-marble'))
    expect(tex).toHaveLength(1)
    expect(tex[0]).toMatch(/\.webp$/)
    expect(readFileSync(join(outDir, 'assets', tex[0])).length).toBeLessThan(300 * 1024)
  })
})
