/**
 * Guards the Supabase keep-alive setup. The project paused in Nov 2026 because
 * the old workflow only pinged /auth/v1/health (no DB activity), and GitHub
 * later disabled the scheduled workflow for repo inactivity.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const root = process.cwd() // vitest runs from the repo root
const workflow = readFileSync(resolve(root, '.github/workflows/keep-supabase-alive.yml'), 'utf8')
// Executable lines only — comments may mention endpoints we deliberately avoid
const workflowCode = workflow.split('\n').filter(l => !l.trim().startsWith('#')).join('\n')
const migration = readFileSync(resolve(root, 'supabase/migrations/030_keepalive_heartbeat.sql'), 'utf8')

describe('keep-supabase-alive workflow', () => {
  it('runs at least daily', () => {
    const cron = workflow.match(/cron:\s*"([^"]+)"/)?.[1]
    expect(cron).toBeDefined()
    const [, , dayOfMonth, month, dayOfWeek] = cron.split(/\s+/)
    expect([dayOfMonth, month, dayOfWeek]).toEqual(['*', '*', '*'])
  })

  it('performs a real database write via the keepalive_ping RPC', () => {
    expect(workflow).toContain('/rest/v1/rpc/keepalive_ping')
    expect(workflow).toMatch(/-X POST/)
  })

  it('performs a real database read', () => {
    expect(workflow).toContain('/rest/v1/experiences')
  })

  it('does not rely on the auth health endpoint (it does not count as activity)', () => {
    expect(workflowCode).not.toContain('/auth/v1/health')
  })

  it('re-enables itself so GitHub inactivity cannot disable it', () => {
    expect(workflow).toMatch(/actions:\s*write/)
    expect(workflow).toContain('/enable')
    expect(workflow).toMatch(/if:\s*always\(\)/)
  })
})

describe('030_keepalive_heartbeat migration', () => {
  it('creates a single-row heartbeat table with RLS enabled', () => {
    expect(migration).toMatch(/CREATE TABLE IF NOT EXISTS public\.keepalive/)
    expect(migration).toMatch(/CHECK \(id = 1\)/)
    expect(migration).toMatch(/ALTER TABLE public\.keepalive ENABLE ROW LEVEL SECURITY/)
  })

  it('throttles writes so the public anon key cannot spam the table', () => {
    expect(migration).toMatch(/INTERVAL '1 hour'/)
    expect(migration).toMatch(/WHERE public\.keepalive\.pinged_at <= NOW\(\) - INTERVAL '1 hour'/)
  })

  it('exposes only the keepalive_ping function to anon', () => {
    expect(migration).toMatch(/SECURITY DEFINER/)
    expect(migration).toMatch(/SET search_path = public/)
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.keepalive_ping\(\) TO anon/)
    expect(migration).not.toMatch(/CREATE POLICY/)
  })
})
