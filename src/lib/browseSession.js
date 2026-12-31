// Browse remembers the visitor's search while they look at an experience and come back.
// Kept in sessionStorage: this tab only, gone when the tab closes, never sent anywhere.
// The AI's reading of the question (filters) is kept too, so coming back re-runs the
// database query only, with no second AI call.
import { sanitizeFilters } from './experienceFilters'

export const BROWSE_STATE_KEY = 'vtopia_browse_state'
const VERSION = 1
const MAX_AGE_MS = 6 * 60 * 60 * 1000 // a stale search from hours ago isn't "coming back"

const session = () => { try { return globalThis.sessionStorage } catch { return undefined } }

export function saveBrowseState(state, storage = session(), now = Date.now()) {
  try {
    storage?.setItem(BROWSE_STATE_KEY, JSON.stringify({ v: VERSION, at: now, ...state }))
  } catch { /* storage full or blocked: just don't remember */ }
}

export function loadBrowseState(storage = session(), now = Date.now()) {
  try {
    const raw = storage?.getItem(BROWSE_STATE_KEY)
    if (!raw) return null
    const s = JSON.parse(raw)
    if (s?.v !== VERSION || typeof s.at !== 'number' || now - s.at > MAX_AGE_MS) return null
    const nl = s.nl && typeof s.nl.query === 'string' && s.nl.filters && typeof s.nl.filters === 'object'
      ? { query: s.nl.query.slice(0, 200), filters: s.nl.filters, source: s.nl.source === 'local' ? 'local' : 'ai' }
      : null
    return {
      search: typeof s.search === 'string' ? s.search.slice(0, 200) : '',
      category: typeof s.category === 'string' ? s.category : 'all',
      budget: Number.isFinite(s.budget) ? s.budget : 500,
      sort: typeof s.sort === 'string' ? s.sort : 'Recommended',
      openNow: s.openNow === true,
      goodForToday: s.goodForToday === true,
      filters: sanitizeFilters(s.filters),
      count: Number.isInteger(s.count) && s.count > 0 ? s.count : null,
      scrollY: Number.isFinite(s.scrollY) && s.scrollY > 0 ? s.scrollY : 0,
      nl,
    }
  } catch {
    return null
  }
}

export function clearBrowseState(storage = session()) {
  try { storage?.removeItem(BROWSE_STATE_KEY) } catch { /* ignore */ }
}
