import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  KC_DISTRICTS, districtCamera, fractionalIndex, interpolateCamera, easeInOutCubic, getDistrict,
} from '../lib/districts'
import { startHandoff, endHandoff, handoffActive } from '../lib/handoff'

describe('fractionalIndex', () => {
  const centers = [100, 312, 524]
  it('is whole on a card centre and fractional between', () => {
    expect(fractionalIndex(centers, 100)).toBe(0)
    expect(fractionalIndex(centers, 312)).toBe(1)
    expect(fractionalIndex(centers, 206)).toBeCloseTo(0.5)
    expect(fractionalIndex(centers, 471)).toBeCloseTo(1.75)
  })
  it('clamps past either end and handles no cards', () => {
    expect(fractionalIndex(centers, -50)).toBe(0)
    expect(fractionalIndex(centers, 9999)).toBe(2)
    expect(fractionalIndex([], 10)).toBe(0)
  })
})

describe('interpolateCamera', () => {
  const a = districtCamera(getDistrict('river-market'))
  const b = districtCamera(getDistrict('plaza'))

  it('lands exactly on each district at the ends', () => {
    expect(interpolateCamera(a, b, 0)).toEqual({ center: a.center, zoom: a.zoom, pitch: a.pitch, bearing: a.bearing })
    const end = interpolateCamera(a, b, 1)
    expect(end.center[0]).toBeCloseTo(b.center[0], 10)
    expect(end.center[1]).toBeCloseTo(b.center[1], 10)
    expect(end.zoom).toBeCloseTo(b.zoom, 10)
    expect(end.pitch).toBeCloseTo(b.pitch, 10)
    expect(((end.bearing - b.bearing) % 360 + 360) % 360).toBeCloseTo(0, 10)
  })

  it('pulls back mid-way, more for districts further apart', () => {
    const mid = interpolateCamera(a, b, 0.5)
    expect(mid.zoom).toBeLessThan(Math.min(a.zoom, b.zoom))
    expect(mid.pitch).toBeLessThan(Math.min(a.pitch, b.pitch))
    const near = districtCamera(getDistrict('crossroads'))
    const nearMid = interpolateCamera(districtCamera(getDistrict('power-light')), near, 0.5)
    const pullFar = (a.zoom + b.zoom) / 2 - mid.zoom
    const pullNear = (getDistrict('power-light').camera.zoom + near.zoom) / 2 - nearMid.zoom
    expect(pullFar).toBeGreaterThan(pullNear)
  })

  it('without the arc it is a straight blend', () => {
    const mid = interpolateCamera(a, b, 0.5, { arc: false })
    expect(mid.zoom).toBeCloseTo((a.zoom + b.zoom) / 2)
  })

  it('turns the short way round', () => {
    const cam = { center: [-94.58, 39.1], zoom: 15, pitch: 50 }
    const mid = interpolateCamera({ ...cam, bearing: 170 }, { ...cam, bearing: -170 }, 0.5, { arc: false })
    expect(Math.abs(Math.abs(mid.bearing) - 180)).toBeLessThan(1e-9)
  })

  it('moves smoothly: no jumps as the carousel scrolls card to card', () => {
    let prev = null
    for (let i = 0; i < KC_DISTRICTS.length - 1; i++) {
      for (let s = 0; s <= 20; s++) {
        const c = interpolateCamera(districtCamera(KC_DISTRICTS[i]), districtCamera(KC_DISTRICTS[i + 1]), s / 20)
        if (prev) {
          expect(Math.abs(c.zoom - prev.zoom)).toBeLessThan(0.75)
          expect(Math.abs(c.center[0] - prev.center[0])).toBeLessThan(0.05)
        }
        prev = c
      }
    }
  })

  it('easing starts and ends gently', () => {
    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(1)).toBe(1)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5)
    expect(easeInOutCubic(0.05)).toBeLessThan(0.05)
  })
})

describe('handoff overlay', () => {
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

  it('opens from the given point and survives until ended', () => {
    vi.useFakeTimers()
    const el = startHandoff({ x: 420, y: 300, label: 'Kansas City' })
    expect(handoffActive()).toBe(true)
    expect(el.style.getPropertyValue('--hx')).toBe('420px')
    expect(el.textContent).toContain('Kansas City')
    expect(el.getAttribute('aria-hidden')).toBe('true')
    expect(endHandoff()).toBe(true)
    expect(el.classList.contains('is-closing')).toBe(true)
    expect(endHandoff()).toBe(false) // already closing
    vi.advanceTimersByTime(1000)
    expect(handoffActive()).toBe(false)
  })

  it('removes itself if the map never ends it', () => {
    vi.useFakeTimers()
    startHandoff({})
    vi.advanceTimersByTime(9000)
    expect(handoffActive()).toBe(false)
  })

  it('a second start replaces the first', () => {
    startHandoff({ label: 'one' })
    startHandoff({ label: 'two' })
    expect(document.querySelectorAll('#vt-handoff')).toHaveLength(1)
    expect(document.body.textContent).toContain('two')
  })

  it('label is text, not HTML', () => {
    startHandoff({ label: '<img src=x onerror=alert(1)>' })
    expect(document.querySelector('#vt-handoff img')).toBeNull()
  })
})
