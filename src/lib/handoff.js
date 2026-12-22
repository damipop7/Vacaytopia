/**
 * Globe → 3D map transition overlay. It lives on document.body (outside
 * React) so it survives the route change: the globe opens it with a circular
 * reveal from the Kansas City pin, and the 3D map fades it away once its first
 * frame has rendered, so the visitor never sees a blank page in between.
 */
const ID = 'vt-handoff'
const SAFETY_MS = 8000
const FADE_MS = 900

export function startHandoff({ x, y, label = 'Kansas City' } = {}) {
  if (typeof document === 'undefined') return null
  document.getElementById(ID)?.remove()
  const el = document.createElement('div')
  el.id = ID
  el.className = 'vt-handoff'
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--hx', `${Number.isFinite(x) ? x : window.innerWidth / 2}px`)
  el.style.setProperty('--hy', `${Number.isFinite(y) ? y : window.innerHeight / 2}px`)
  const inner = document.createElement('div')
  inner.className = 'vt-handoff__inner'
  const title = document.createElement('div')
  title.className = 'vt-handoff__title'
  title.textContent = label
  const sub = document.createElement('div')
  sub.className = 'vt-handoff__sub'
  sub.textContent = 'Entering the 3D map'
  inner.append(title, sub)
  el.append(inner)
  document.body.appendChild(el)
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-open')))
  el.dataset.safety = String(setTimeout(endHandoff, SAFETY_MS))
  return el
}

/** Fade the overlay out and remove it. Returns false if there was none. */
export function endHandoff() {
  if (typeof document === 'undefined') return false
  const el = document.getElementById(ID)
  if (!el || el.classList.contains('is-closing')) return false
  clearTimeout(Number(el.dataset.safety))
  el.classList.add('is-closing')
  setTimeout(() => el.remove(), FADE_MS)
  return true
}

export const handoffActive = () => typeof document !== 'undefined' && !!document.getElementById(ID)
