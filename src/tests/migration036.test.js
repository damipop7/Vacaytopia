import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const dir = join(process.cwd(), 'supabase/migrations')
const sql = readFileSync(join(dir, '036_admin_policy_hardening.sql'), 'utf8')

describe('migration 036', () => {
  it('drops the user_metadata-based admin update policy', () => {
    expect(sql).toMatch(/DROP POLICY IF EXISTS "Admins can update all profiles" ON public\.profiles/)
  })
  it('lets anon evaluate is_admin() (used by the profiles read policy)', () => {
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.is_admin\(\) TO anon/)
  })
})

describe('no migration trusts user-editable metadata for authorization', () => {
  it('no policy reads user_metadata', () => {
    const offenders = readdirSync(dir).filter(f => f.endsWith('.sql'))
      .filter(f => /CREATE POLICY[\s\S]*?user_metadata[\s\S]*?;/i.test(
        readFileSync(join(dir, f), 'utf8').replace(/--.*$/gm, '')))
    expect(offenders).toEqual([])
  })
})
