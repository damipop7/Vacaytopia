/**
 * The home globe's texture came from unpkg.com: an outage there blanked the globe,
 * and the request failed CORS on localhost. Assets the page needs to render must
 * ship with the site, not load from a public package CDN.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
const CDN = /\/\/(unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\b/

function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'tests' ? [] : sourceFiles(p)
    return /\.(jsx?|tsx?|css|html)$/.test(name) ? [p] : []
  })
}

describe('self-hosted assets', () => {
  it('nothing in src/ or index.html loads from a package CDN', () => {
    const offenders = [...sourceFiles(join(ROOT, 'src')), join(ROOT, 'index.html')]
      .filter(f => CDN.test(readFileSync(f, 'utf8')))
      .map(f => f.slice(ROOT.length + 1))
    expect(offenders).toEqual([])
  })

  it('the globe uses the bundled earth texture', () => {
    const globe = readFileSync(join(ROOT, 'src/components/ui/VtopiaGlobe.jsx'), 'utf8')
    expect(globe).toMatch(/import earthTexture from '\.\.\/\.\.\/assets\/earth-blue-marble\.webp'/)
    expect(globe).toMatch(/globeImageUrl=\{earthTexture\}/)
    expect(existsSync(join(ROOT, 'src/assets/earth-blue-marble.webp'))).toBe(true)
  })
})
