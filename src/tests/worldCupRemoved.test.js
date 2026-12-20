/**
 * Guard: the FIFA World Cup 2026 is over and its pages were removed.
 * Fails if World Cup pages, routes, nav links, the feature flag, or user-facing
 * "World Cup" copy come back. Old /world-cup links must redirect to /kansas-city.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import process from 'node:process'

const root = process.cwd()

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name === 'tests' || name === 'node_modules') continue
      walk(full, exts, out)
    } else if (exts.some(e => name.endsWith(e))) {
      out.push(full)
    }
  }
  return out
}

describe('World Cup removed', () => {
  it('World Cup page files are gone', () => {
    for (const f of ['WorldCupPage', 'WCArgentinaPage', 'WCNetherlandsPage', 'WCMatchDayPage', 'WCKansasCityGuidePage']) {
      expect(existsSync(resolve(root, `src/pages/${f}.jsx`)), f).toBe(false)
    }
  })

  it('/world-cup/* redirects to the KC guide', () => {
    const app = readFileSync(resolve(root, 'src/App.jsx'), 'utf8')
    expect(app).toMatch(/<Route path="\/world-cup\/\*"\s+element=\{<Navigate to="\/kansas-city" replace \/>\}/)
  })

  it('no World Cup copy, flag, or translation keys in src/, index.html, manifest or edge functions', () => {
    const files = [
      ...walk(resolve(root, 'src'), ['.js', '.jsx', '.ts', '.tsx']),
      ...walk(resolve(root, 'supabase/functions'), ['.ts']),
      resolve(root, 'index.html'),
      resolve(root, 'public/site.webmanifest'),
      resolve(root, 'scripts/generateAssets.ts'), // regenerates public/og-image.png
    ]
    const appJsx = resolve(root, 'src/App.jsx')
    const hits = []
    for (const file of files) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        // The redirect route in App.jsx (and its comment) are the only allowed mentions
        if (file === appJsx && /World Cup 2026 is over/.test(line)) return
        if (file === appJsx && /<Route path="\/world-cup\/\*"[^>]*<Navigate to="\/kansas-city"/.test(line)) return
        if (/world.?cup|\bFIFA\b|FEATURE_WORLD_CUP|'wc\.|nav\.worldCup/i.test(line)) {
          hits.push(`${relative(root, file)}:${i + 1}: ${line.trim().slice(0, 100)}`)
        }
      })
    }
    expect(hits, hits.join('\n')).toEqual([])
  })
})
