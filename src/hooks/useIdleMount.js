import { useEffect, useState } from 'react'

/** True when the visitor asked their browser to save data (Chrome/Android "Lite"/Data Saver). */
export function prefersReducedData() {
  return typeof navigator !== 'undefined' && navigator.connection?.saveData === true
}

/**
 * Becomes true once the browser is idle after first paint (or after `timeout` ms),
 * so heavy, non-essential widgets (the home globe: ~500 KB of three.js plus its
 * texture) don't compete with the headline, fonts and buttons for bandwidth and CPU.
 * Stays false while `disabled`.
 */
export function useIdleMount({ timeout = 2000, disabled = false } = {}) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (disabled || ready) return undefined
    const go = () => setReady(true)
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(go, { timeout })
      return () => window.cancelIdleCallback?.(id)
    }
    const t = window.setTimeout(go, 300)
    return () => window.clearTimeout(t)
  }, [disabled, ready, timeout])

  return ready
}
