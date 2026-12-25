/** Repo hygiene: personal files stay out of git; no fake client-side admin gates. */
import { describe, it, expect } from 'vitest'
import { execSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
const ignored = f => {
  try { execSync(`git check-ignore -q "${f}"`, { cwd: ROOT }); return true } catch { return false }
}

describe('.gitignore', () => {
  it.each(['missing-emails.csv', 'Vtopia_Improvements.docx', 'exports/users.csv', 'supabase/.temp/pooler-url', '.env'])(
    'ignores %s', f => expect(ignored(f)).toBe(true),
  )
})

function files(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'tests' ? [] : files(p)
    return /\.(jsx?|tsx?)$/.test(n) ? [p] : []
  })
}

describe('client code', () => {
  it('never gates access with a password from a VITE_ env var (those are public)', () => {
    const bad = files(join(ROOT, 'src')).filter(f => /VITE_[A-Z_]*PASSWORD/.test(readFileSync(f, 'utf8')))
    expect(bad.map(f => f.slice(ROOT.length + 1))).toEqual([])
  })
})
