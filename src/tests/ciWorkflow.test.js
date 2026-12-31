// The CI workflow must keep running lint and the unit tests on pull requests,
// without secrets (the repo is public).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const yml = readFileSync('.github/workflows/ci.yml', 'utf8')

describe('CI workflow', () => {
  it('runs on pull requests and pushes to main', () => {
    expect(yml).toMatch(/^\s*pull_request:/m)
    expect(yml).toMatch(/push:\s*\n\s*branches: \[main\]/)
  })
  it('runs lint and the unit tests, skipping live tests', () => {
    expect(yml).toContain('npm run lint')
    expect(yml).toMatch(/vitest run .*--exclude "src\/tests\/live\/\*\*"/)
  })
  it('uses no secrets and read-only permissions', () => {
    expect(yml).not.toMatch(/secrets\./)
    expect(yml).toMatch(/permissions:\s*\n\s*contents: read/)
  })

  it('only uses placeholder Supabase values, never a real project', () => {
    expect(yml).toContain('VITE_SUPABASE_URL: http://127.0.0.1:54321')
    expect(yml).not.toMatch(/supabase\.co/)
    expect(yml).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/) // a real anon key is a JWT
  })
})
