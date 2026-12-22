import { describe, it, expect } from 'vitest'
import cfg from '../../vercel.json'

// geolocation=() makes every browser silently refuse location — Near Me and
// the 3D map's locate button then report "Location access was denied" without
// ever asking the visitor. Location must be allowed for our own origin.
describe('vercel.json Permissions-Policy', () => {
  const policy = cfg.headers.flatMap(h => h.headers).find(h => h.key.toLowerCase() === 'permissions-policy')?.value ?? ''

  it('allows geolocation for the site itself', () => {
    expect(policy).toMatch(/geolocation=\(self\)/)
    expect(policy).not.toMatch(/geolocation=\(\)/)
  })

  it('still blocks camera and microphone', () => {
    expect(policy).toMatch(/camera=\(\)/)
    expect(policy).toMatch(/microphone=\(\)/)
  })
})
