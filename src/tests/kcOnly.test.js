/**
 * Guard: Vtopia serves Kansas City only. Fails if a former city's name comes
 * back into the shipped front end, the sitemap, or the edge functions.
 *
 * Allowed: time-zone labels like "New York" in LocalClock (offsets for
 * international visitors, not a destination) — the pattern below matches full
 * destination names only.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import process from 'node:process'

const root = process.cwd()
const FORMER = /\b(Miami|New York City|Orlando|Las Vegas|New Orleans|Austin)\b/i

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

function offenders(files) {
  const hits = []
  for (const file of files) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (FORMER.test(line)) hits.push(`${relative(root, file)}:${i + 1}: ${line.trim().slice(0, 100)}`)
    })
  }
  return hits
}

describe('KC-only guard', () => {
  it('no former city names in src/ (excluding tests)', () => {
    const hits = offenders(walk(resolve(root, 'src'), ['.js', '.jsx', '.ts', '.tsx']))
    expect(hits, hits.join('\n')).toEqual([])
  })

  it('no former city URLs in the sitemap', () => {
    const sitemap = readFileSync(resolve(root, 'public/sitemap.xml'), 'utf8')
    expect(sitemap).not.toMatch(/\/browse\/(miami|new-york-city|orlando|las-vegas|new-orleans|austin)\b/)
    expect(sitemap).toContain('/browse/kansas-city')
  })

  it('no former city names in edge functions', () => {
    const hits = offenders(walk(resolve(root, 'supabase/functions'), ['.ts']))
    expect(hits, hits.join('\n')).toEqual([])
  })

  it('migration 031 hides (not deletes) non-KC listings and cities', () => {
    const sql = readFileSync(resolve(root, 'supabase/migrations/031_kc_only.sql'), 'utf8')
    expect(sql).toMatch(/UPDATE public\.experiences\s+SET is_active = false/)
    expect(sql).toMatch(/UPDATE public\.cities\s+SET is_active = false/)
    expect(sql).not.toMatch(/\bDELETE\b/i)
  })

  it('migration 031 blocks re-activating non-KC listings with a trigger', () => {
    const sql = readFileSync(resolve(root, 'supabase/migrations/031_kc_only.sql'), 'utf8')
    expect(sql).toMatch(/IF NEW\.is_active AND NEW\.city IS DISTINCT FROM 'Kansas City' THEN\s+RAISE EXCEPTION/)
    expect(sql).toMatch(/CREATE TRIGGER experiences_kc_only\s+BEFORE INSERT OR UPDATE OF is_active, city ON public\.experiences/)
  })
})
