/**
 * profiles used to be readable by anyone (`using (true)`), exposing every user's
 * email to whoever held the public anon key. Migration 035 makes rows private
 * (own + admin); reviewer names come from the review_authors view.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()

// ── Fake Supabase for useExperience ──────────────────────────────────────────
const calls = []
let authorsResult
const experienceRow = {
  id: 'x1',
  title: 'Joe’s',
  reviews: [
    { id: 'r1', user_id: 'u1', body: 'Great' },
    { id: 'r2', user_id: 'u2', body: 'Fine' },
    { id: 'r3', user_id: 'u1', body: 'Again' },
  ],
}

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table) => {
      const q = {
        select: (cols) => { calls.push([table, 'select', cols]); return q },
        eq: () => q,
        in: async (col, ids) => { calls.push([table, 'in', col, ids]); return authorsResult },
        maybeSingle: async () => ({ data: structuredClone(experienceRow), error: null }),
      }
      return q
    },
  },
}))

const { attachReviewAuthors } = await import('../hooks/useRecommendations')

beforeEach(() => {
  calls.length = 0
  authorsResult = { data: [{ id: 'u1', first_name: 'Ana', last_name: 'Diaz', avatar_url: null }], error: null }
})

describe('attachReviewAuthors', () => {
  it('puts names on reviews as r.profiles, null when unknown', () => {
    const out = attachReviewAuthors(experienceRow.reviews, authorsResult.data)
    expect(out[0].profiles).toEqual({ first_name: 'Ana', last_name: 'Diaz', avatar_url: null })
    expect(out[1].profiles).toBeNull()
    expect(out[2].profiles.first_name).toBe('Ana')
  })
  it('handles missing inputs', () => {
    expect(attachReviewAuthors(null, null)).toEqual([])
    expect(attachReviewAuthors([{ id: 'r', user_id: 'u' }], undefined)[0].profiles).toBeNull()
  })
})

describe('useExperience', () => {
  async function runQuery() {
    const { QueryClient } = await import('@tanstack/react-query')
    const { renderHook, waitFor } = await import('@testing-library/react')
    const { createElement } = await import('react')
    const { QueryClientProvider } = await import('@tanstack/react-query')
    const { useExperience } = await import('../hooks/useRecommendations')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }) => createElement(QueryClientProvider, { client }, children)
    const { result } = renderHook(() => useExperience('x1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    return result.current.data
  }

  it('does not embed the private profiles table, and looks names up in review_authors once', async () => {
    const data = await runQuery()
    const expSelect = calls.find(c => c[0] === 'experiences')[2]
    expect(expSelect).not.toMatch(/profiles/)
    expect(calls).toContainEqual(['review_authors', 'in', 'id', ['u1', 'u2']])
    expect(calls.some(c => c[0] === 'profiles')).toBe(false)
    expect(data.reviews.map(r => r.profiles?.first_name ?? null)).toEqual(['Ana', null, 'Ana'])
  })

  it('still returns the reviews, unnamed, when the name lookup fails', async () => {
    authorsResult = { data: null, error: { message: 'relation "review_authors" does not exist' } }
    const data = await runQuery()
    expect(data.reviews).toHaveLength(3)
    expect(data.reviews.every(r => r.profiles === null)).toBe(true)
  })
})

// ── Migration 035 ────────────────────────────────────────────────────────────
describe('migration 035_profiles_privacy.sql', () => {
  const sql = readFileSync(join(ROOT, 'supabase/migrations/035_profiles_privacy.sql'), 'utf8')

  it('drops the public read policy', () => {
    expect(sql).toMatch(/DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public\.profiles/)
  })

  it('lets people read only their own profile, and admins all', () => {
    expect(sql).toMatch(/"Users can view their own profile"[\s\S]*FOR SELECT[\s\S]*USING \(auth\.uid\(\) = id\)/)
    expect(sql).toMatch(/"Admins can view all profiles"[\s\S]*FOR SELECT[\s\S]*USING \(public\.is_admin\(\)\)/)
  })

  it('review_authors exposes names and photo only, never email, only for review authors', () => {
    const view = sql.slice(sql.indexOf('CREATE VIEW public.review_authors'), sql.indexOf('REVOKE ALL ON public.review_authors'))
    expect(view).toMatch(/SELECT p\.id, p\.first_name, p\.last_name, p\.avatar_url\s/)
    expect(view).not.toMatch(/email|bio|home_city|role|\*/)
    expect(view).toMatch(/EXISTS \(SELECT 1 FROM public\.reviews r WHERE r\.user_id = p\.id\)/)
    expect(sql).toMatch(/GRANT SELECT ON public\.review_authors TO anon, authenticated/)
  })
})

// ── Guard: only the admin dashboard reads other people's profiles ────────────
function sourceFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === 'tests' ? [] : sourceFiles(p)
    return /\.(jsx?|tsx?)$/.test(name) ? [p] : []
  })
}

describe('profiles access in the app', () => {
  it('no page outside the admin dashboard embeds profiles in a query', () => {
    const offenders = sourceFiles(join(ROOT, 'src'))
      .filter(f => !/AdminPage\.jsx$/.test(f))
      .filter(f => /\bprofiles\s*\(/.test(readFileSync(f, 'utf8')))
      .map(f => f.slice(ROOT.length + 1))
    expect(offenders).toEqual([])
  })
})
