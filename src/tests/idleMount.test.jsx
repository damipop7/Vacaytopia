/**
 * The home globe (~500 KB of three.js + texture) mounts only once the browser is
 * idle, and on Data Saver only when the visitor asks for it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useIdleMount, prefersReducedData } from '../hooks/useIdleMount'

afterEach(() => {
  delete window.requestIdleCallback
  delete window.cancelIdleCallback
  vi.useRealTimers()
  Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true })
})

describe('useIdleMount', () => {
  it('waits for requestIdleCallback, passing the timeout', () => {
    let fire
    window.requestIdleCallback = vi.fn((cb) => { fire = cb; return 7 })
    window.cancelIdleCallback = vi.fn()

    const { result } = renderHook(() => useIdleMount({ timeout: 1500 }))
    expect(result.current).toBe(false)
    expect(window.requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 1500 })

    act(() => fire())
    expect(result.current).toBe(true)
  })

  it('falls back to a short timer where requestIdleCallback is missing (Safari)', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useIdleMount())
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(300))
    expect(result.current).toBe(true)
  })

  it('stays false while disabled, then mounts once enabled', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ disabled }) => useIdleMount({ disabled }), {
      initialProps: { disabled: true },
    })
    act(() => vi.advanceTimersByTime(5000))
    expect(result.current).toBe(false)

    rerender({ disabled: false })
    act(() => vi.advanceTimersByTime(300))
    expect(result.current).toBe(true)
  })

  it('cancels the idle callback on unmount', () => {
    window.requestIdleCallback = vi.fn(() => 42)
    window.cancelIdleCallback = vi.fn()
    const { unmount } = renderHook(() => useIdleMount())
    unmount()
    expect(window.cancelIdleCallback).toHaveBeenCalledWith(42)
  })
})

describe('prefersReducedData', () => {
  it('is true only when the browser reports Data Saver', () => {
    expect(prefersReducedData()).toBe(false)
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
    expect(prefersReducedData()).toBe(true)
    Object.defineProperty(navigator, 'connection', { value: { saveData: false }, configurable: true })
    expect(prefersReducedData()).toBe(false)
  })
})
