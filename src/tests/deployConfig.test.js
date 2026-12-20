/**
 * Guards production config that unit tests of components can't see.
 *
 * - vercel.json once sent `Permissions-Policy: geolocation=()`, which makes the
 *   browser deny navigator.geolocation on vtopia.world, so "Near Me" could never
 *   work in production (it worked on localhost, where the header isn't sent).
 * - react-router < 7.18.5 has several high-severity advisories (npm audit).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const root = process.cwd() // vitest runs from the repo root
const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))

function header(name) {
  for (const rule of vercel.headers ?? []) {
    const h = rule.headers.find(x => x.key.toLowerCase() === name.toLowerCase())
    if (h) return h.value
  }
  return undefined
}

function directive(policy, feature) {
  return policy
    .split(',')
    .map(s => s.trim())
    .find(s => s.startsWith(`${feature}=`))
}

describe('vercel.json Permissions-Policy', () => {
  const policy = header('Permissions-Policy')

  it('is set', () => {
    expect(policy).toBeDefined()
  })

  it('allows geolocation for our own origin (Near Me)', () => {
    expect(directive(policy, 'geolocation')).toBe('geolocation=(self)')
  })

  it('still blocks camera and microphone', () => {
    expect(directive(policy, 'camera')).toBe('camera=()')
    expect(directive(policy, 'microphone')).toBe('microphone=()')
  })
})

describe('react-router security floor', () => {
  const lock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8'))

  function atLeast(version, min) {
    const a = version.split('.').map(Number)
    const b = min.split('.').map(Number)
    for (let i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return a[i] > b[i]
    }
    return true
  }

  it.each(['react-router', 'react-router-dom'])('%s is >= 7.18.5', (pkg) => {
    const installed = lock.packages[`node_modules/${pkg}`]?.version
    expect(installed).toBeDefined()
    expect(atLeast(installed, '7.18.5')).toBe(true)
  })
})
