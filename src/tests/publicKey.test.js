/**
 * AI chat/search must accept the site's legacy anon key even when the runtime
 * hands functions the new sb_publishable key (outage 2026-12-24).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { isPublicKey, projectRef } from '../../supabase/functions/_shared/publicKey'

const URL = 'https://vtxikcqasjxyjlxsxdof.supabase.co'
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const jwt = payload => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.sig`

describe('isPublicKey', () => {
  it('accepts the runtime key exactly', () => {
    expect(isPublicKey('sb_publishable_abc', 'sb_publishable_abc', URL)).toBe(true)
  })
  it('accepts this project’s legacy anon JWT when the runtime key is the new one', () => {
    expect(isPublicKey(jwt({ iss: 'supabase', ref: 'vtxikcqasjxyjlxsxdof', role: 'anon' }), 'sb_publishable_abc', URL)).toBe(true)
  })
  it('rejects other projects, other roles, junk and missing keys', () => {
    expect(isPublicKey(jwt({ ref: 'someoneelse', role: 'anon' }), 'sb_publishable_abc', URL)).toBe(false)
    expect(isPublicKey(jwt({ ref: 'vtxikcqasjxyjlxsxdof', role: 'service_role' }), 'x', URL)).toBe(false)
    expect(isPublicKey('not.a.jwt!', 'x', URL)).toBe(false)
    expect(isPublicKey('sb_publishable_other', 'sb_publishable_abc', URL)).toBe(false)
    expect(isPublicKey(null, 'x', URL)).toBe(false)
    expect(isPublicKey('', '', URL)).toBe(false)
  })
  it('projectRef parses the Supabase URL', () => {
    expect(projectRef(URL)).toBe('vtxikcqasjxyjlxsxdof')
    expect(projectRef('http://localhost:54321')).toBeNull()
  })
})

describe('anon-gated AI functions use isPublicKey, not an exact key match', () => {
  it.each(['experience-chat', 'nl-search'])('%s', f => {
    const src = readFileSync(`supabase/functions/${f}/index.ts`, 'utf8')
    expect(src).toMatch(/isPublicKey\(req\.headers\.get\("apikey"\)/)
    expect(src).not.toMatch(/!== ANON_KEY/)
  })
})
