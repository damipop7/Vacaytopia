import { useCallback, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EXPERIENCE_COLUMNS } from './useRecommendations'
import {
  sanitizeNlFilters, parseQueryLocally, applyNlFilters, rankNlResults,
  isEmptyNlFilters, NL_MAX_QUERY_LEN,
} from '../lib/nlSearch'

/**
 * Ask Claude (via the nl-search edge function) to turn a sentence into
 * filters, then query every active listing with them. Falls back to the
 * rule-based parser when the function is unreachable, so search never breaks.
 * Nothing is stored on a server. BrowsePage keeps the last search in sessionStorage
 * (this tab only) so coming back from a listing restores it via restore().
 */
export async function interpretQuery(query, invoke = (body) => supabase.functions.invoke('nl-search', { body })) {
  const q = String(query ?? '').slice(0, NL_MAX_QUERY_LEN)
  try {
    const { data, error } = await invoke({ query: q })
    if (error || !data?.filters) throw error ?? new Error('no filters')
    const filters = sanitizeNlFilters(data.filters)
    if (!isEmptyNlFilters(filters)) return { filters, source: 'ai' }
  } catch {
    // fall through to the local parser
  }
  return { filters: parseQueryLocally(q), source: 'local' }
}

export async function fetchNlResults(filters, city, client = supabase) {
  const base = client.from('experiences').select(EXPERIENCE_COLUMNS).eq('is_active', true).eq('city', city)
  const { data, error } = await applyNlFilters(base, filters)
  if (error) throw error
  return rankNlResults(data ?? [], filters)
}

export function useNaturalSearch(city) {
  const [state, setState] = useState({
    status: 'idle', // idle | loading | done | error
    query: '',
    filters: null,
    source: null,
    results: [],
  })
  const runId = useRef(0)

  const run = useCallback(async (query) => {
    const id = ++runId.current
    setState(s => ({ ...s, status: 'loading', query }))
    try {
      const { filters, source } = await interpretQuery(query)
      const results = await fetchNlResults(filters, city)
      if (id !== runId.current) return null // a newer search superseded this one
      setState({ status: 'done', query, filters, source, results })
      return filters
    } catch {
      if (id !== runId.current) return null
      setState(s => ({ ...s, status: 'error', results: [] }))
      return null
    }
  }, [city])

  // Coming back to Browse: re-run the saved filters against the database.
  // No AI call, so it costs nothing and doesn't count against the AI limits.
  const restore = useCallback(async ({ query, filters, source }) => {
    const id = ++runId.current
    const clean = sanitizeNlFilters(filters)
    setState(s => ({ ...s, status: 'loading', query }))
    try {
      const results = await fetchNlResults(clean, city)
      if (id !== runId.current) return null
      setState({ status: 'done', query, filters: clean, source, results })
      return clean
    } catch {
      if (id !== runId.current) return null
      setState(s => ({ ...s, status: 'error', results: [] }))
      return null
    }
  }, [city])

  const clear = useCallback(() => {
    runId.current++
    setState({ status: 'idle', query: '', filters: null, source: null, results: [] })
  }, [])

  return { ...state, active: state.status !== 'idle', run, restore, clear }
}
