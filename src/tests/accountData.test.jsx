// Self-service privacy: Download my data, Delete account, working email /
// password controls, and a Privacy page that matches what the site does.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const db = vi.hoisted(() => ({ rows: {}, errors: {}, calls: [], rpc: vi.fn(), updateUser: vi.fn() }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: table => ({
      select: () => ({
        eq: (col, val) => {
          db.calls.push([table, col, val])
          return Promise.resolve(db.errors[table] ? { data: null, error: { message: 'denied' } } : { data: db.rows[table] ?? [], error: null })
        },
        in: (col, vals) => {
          db.calls.push([table, col, vals])
          return Promise.resolve(db.errors[table] ? { data: null, error: { message: 'denied' } } : { data: db.rows[table] ?? [], error: null })
        },
      }),
    }),
    rpc: (...a) => db.rpc(...a),
    auth: { updateUser: (...a) => db.updateUser(...a) },
  },
}))

const auth = vi.hoisted(() => ({ state: {} }))
vi.mock('../store/authStore', () => ({ useAuthStore: sel => (sel ? sel(auth.state) : auth.state) }))

import { EXPORT_TABLES, NOT_EXPORTED, exportMyData, deleteMyAccount, clearDeviceData, deviceData, exportFileName } from '../lib/accountData'
import AccountSettings from '../components/profile/AccountSettings'
import PrivacyPage from '../pages/PrivacyPage'

const ROOT = process.cwd()
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')
const USER = { id: 'u1', email: 'me@example.com', created_at: '2026-01-01', app_metadata: { providers: ['email'] } }

beforeEach(() => {
  db.rows = {}; db.errors = {}; db.calls = []
  db.rpc.mockReset(); db.updateUser.mockReset()
  localStorage.clear(); sessionStorage.clear()
  auth.state = { user: USER, signOut: vi.fn().mockResolvedValue(), requestPasswordReset: vi.fn().mockResolvedValue() }
})

describe('exportMyData', () => {
  it('reads every personal table filtered to the user, plus Vtopia keys on this device', async () => {
    db.rows.wishlists = [{ experience_id: 'e1' }]
    localStorage.setItem('vtopia_map_theme', '"dark"')
    sessionStorage.setItem('vtopia_browse_state', '{"search":"bbq"}')
    localStorage.setItem('someone_else', 'x')
    const data = await exportMyData((await import('../lib/supabase')).supabase, USER)

    expect(db.calls).toHaveLength(EXPORT_TABLES.length)
    for (const [, table, col] of EXPORT_TABLES) expect(db.calls).toContainEqual([table, col, 'u1'])
    expect(data.account).toMatchObject({ id: 'u1', email: 'me@example.com', sign_in_methods: ['email'] })
    expect(data.saved_places).toEqual([{ experience_id: 'e1' }])
    expect(data.on_this_device).toEqual({ 'local:vtopia_map_theme': 'dark', 'session:vtopia_browse_state': { search: 'bbq' } })
    expect(data.could_not_load).toBeUndefined()
  })

  it('exports every column in the migrations that points at a user (or says why not)', () => {
    const dir = 'supabase/migrations/'
    const userCols = new Set()
    for (const f of fs.readdirSync(path.join(ROOT, dir)).sort()) {
      let table = null
      for (const line of read(dir + f).split(/\r?\n/)) {
        const t = line.match(/create table (?:if not exists )?(?:public\.)?(\w+)/i)
        if (t) table = t[1]
        const c = line.match(/^\s*(\w+)\s+uuid\b[^-]*references\s+(?:auth\.users|(?:public\.)?profiles)\b/i)
        if (c && table) userCols.add(`${table}.${c[1]}`)
        const a = line.match(/alter table (?:public\.)?(\w+)\s+add column (?:if not exists )?(\w+)\s+uuid[^-]*references\s+(?:auth\.users|(?:public\.)?profiles)/i)
        if (a) userCols.add(`${a[1]}.${a[2]}`)
      }
    }
    expect(userCols.size).toBeGreaterThan(10)
    const exported = new Set(EXPORT_TABLES.map(([, t, c]) => `${t}.${c}`))
    expect([...userCols].filter(k => !exported.has(k) && !NOT_EXPORTED[k])).toEqual([])
  })

  it('adds budget contributions through the trip memberships', async () => {
    db.rows.trip_members = [{ id: 'm1', trip_id: 't1' }, { id: 'm2', trip_id: 't2' }]
    db.rows.trip_budget_contributions = [{ member_id: 'm1', amount: 40 }]
    const data = await exportMyData((await import('../lib/supabase')).supabase, USER)
    expect(db.calls).toContainEqual(['trip_budget_contributions', 'member_id', ['m1', 'm2']])
    expect(data.trip_budget_contributions).toEqual([{ member_id: 'm1', amount: 40 }])
  })

  it('covers the tables in the data inventory', () => {
    const tables = EXPORT_TABLES.map(t => t[1])
    for (const t of ['profiles', 'quiz_results', 'wishlists', 'itineraries', 'bookings', 'reviews', 'trips', 'trip_members']) expect(tables).toContain(t)
  })

  it('reports tables it could not read instead of failing', async () => {
    db.errors.guide_applications = true
    const data = await exportMyData((await import('../lib/supabase')).supabase, USER)
    expect(data.could_not_load).toEqual(['guide_applications'])
    expect(data.guide_applications).toEqual([])
  })

  it('needs a signed-in user and names the file by date', async () => {
    await expect(exportMyData({}, null)).rejects.toThrow(/Sign in/)
    expect(exportFileName(new Date('2026-12-30T10:00:00Z'))).toBe('vtopia-my-data-2026-12-30.json')
  })
})

describe('device data helpers', () => {
  it('clearDeviceData removes only vtopia_ keys', () => {
    localStorage.setItem('vtopia_persona', '{}'); localStorage.setItem('keep_me', '1')
    sessionStorage.setItem('vtopia_feed_session', '{}')
    clearDeviceData()
    expect(localStorage.getItem('vtopia_persona')).toBeNull()
    expect(sessionStorage.getItem('vtopia_feed_session')).toBeNull()
    expect(localStorage.getItem('keep_me')).toBe('1')
    expect(deviceData()).toEqual({})
  })
})

describe('deleteMyAccount', () => {
  it('calls delete_my_account and passes the database message through', async () => {
    db.rpc.mockResolvedValueOnce({ error: null })
    const { supabase } = await import('../lib/supabase')
    expect(await deleteMyAccount(supabase)).toEqual({ ok: true })
    expect(db.rpc).toHaveBeenCalledWith('delete_my_account')
    db.rpc.mockResolvedValueOnce({ error: { message: 'Your account has 2 booking(s).' } })
    expect(await deleteMyAccount(supabase)).toEqual({ ok: false, message: 'Your account has 2 booking(s).' })
  })
})

describe('migration 043 delete_my_account()', () => {
  const sql = read('supabase/migrations/043_delete_my_account.sql')
  it('acts only on the caller and is closed to anonymous visitors', () => {
    expect(sql).toMatch(/SECURITY DEFINER/)
    expect(sql).toMatch(/me\s+uuid := auth\.uid\(\)/)
    expect(sql).toMatch(/DELETE FROM auth\.users WHERE id = me/)
    expect(sql).not.toMatch(/delete_my_account\(\s*\w+\s+uuid/)   // takes no target argument
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.delete_my_account\(\) FROM PUBLIC, anon/)
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.delete_my_account\(\) TO authenticated/)
  })
  it('keeps payment records and never leaves the site without an admin', () => {
    expect(sql).toMatch(/FROM public\.bookings WHERE user_id = me/)
    expect(sql).toMatch(/only admin/)
    expect(sql).toMatch(/DELETE FROM public\.reviews WHERE user_id = me/)
  })
  it("locks the admin rows before the last-admin check, so two admins can't both pass it", () => {
    const lock = sql.search(/FROM public\.profiles WHERE role = 'admin' FOR UPDATE/)
    expect(lock).toBeGreaterThan(-1)
    expect(lock).toBeLessThan(sql.indexOf("IF EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND role = 'admin')"))
  })
})

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}|{l.state?.notice}</div> }
const settings = () => render(
  <MemoryRouter initialEntries={['/profile']}>
    <Routes>
      <Route path="/profile" element={<AccountSettings />} />
      <Route path="/" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

describe('Profile → Account', () => {
  it('downloads the export as a JSON file', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(await screen.findByText('Downloaded.')).toBeInTheDocument()
    expect(URL.createObjectURL).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
    click.mockRestore()
  })

  it('only deletes after typing DELETE, then signs out and goes home with a notice', async () => {
    db.rpc.mockResolvedValue({ error: null })
    localStorage.setItem('vtopia_persona', '{}')
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const go = screen.getByRole('button', { name: 'Permanently delete' })
    expect(go).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Type DELETE/), { target: { value: 'delete' } })
    expect(go).toBeEnabled()
    fireEvent.click(go)
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/|Your Vtopia account has been deleted.'))
    expect(db.rpc).toHaveBeenCalledWith('delete_my_account')
    expect(auth.state.signOut).toHaveBeenCalled()
    expect(localStorage.getItem('vtopia_persona')).toBeNull()
  })

  it('shows why when the account cannot be deleted (bookings) and stays signed in', async () => {
    db.rpc.mockResolvedValue({ error: { message: 'Your account has 1 booking(s). Email privacy@vtopia.world.' } })
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    fireEvent.change(screen.getByLabelText(/Type DELETE/), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByRole('button', { name: 'Permanently delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/1 booking/)
    expect(auth.state.signOut).not.toHaveBeenCalled()
  })

  it('sends a password reset link to the account email', async () => {
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('me@example.com')
    expect(auth.state.requestPasswordReset).toHaveBeenCalledWith('me@example.com')
  })

  it('changes email through Supabase confirmation', async () => {
    db.updateUser.mockResolvedValue({ error: null })
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.change(screen.getByLabelText('New email address'), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send confirmation' }))
    expect(await screen.findByRole('status')).toHaveTextContent('new@example.com')
    expect(db.updateUser.mock.calls[0][0]).toEqual({ email: 'new@example.com' })
  })

  it('rejects an invalid or unchanged email without calling Supabase', () => {
    settings()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.change(screen.getByLabelText('New email address'), { target: { value: 'me@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send confirmation' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/already your email/)
    expect(db.updateUser).not.toHaveBeenCalled()
  })

  it('has no dead controls left on the profile page', () => {
    const src = read('src/pages/ProfilePage.jsx')
    expect(src).not.toMatch(/Upgrade ★|Price drop alerts|Full GDPR compliance|setPrefs/)
    expect(src).toMatch(/<AccountSettings \/>/)
  })
})

describe('Privacy page', () => {
  const page = () => render(<HelmetProvider><MemoryRouter><PrivacyPage /></MemoryRouter></HelmetProvider>)
  it('names every processor in the data inventory', () => {
    page()
    const text = document.body.textContent
    for (const p of ['Supabase', 'Vercel', 'Stripe', 'Anthropic', 'Google', 'Resend', 'Sentry', 'Formspree', 'OpenFreeMap']) expect(text).toContain(p)
  })
  it('discloses Sentry page timings whenever browser tracing is on', () => {
    page()
    const text = document.body.textContent
    if (/browserTracingIntegration/.test(read('src/main.jsx'))) {
      expect(text).not.toMatch(/stay in your browser and are never sent/)
      expect(text).toMatch(/Sentry[^.]*page-load[^.]*timings/)
    }
    expect(text).toMatch(/contact name, email and phone/)
  })
  it('points to the controls that exist and is dated', () => {
    page()
    const text = document.body.textContent
    expect(text).toContain('Profile → Account → Download my data')
    expect(text).toContain('Profile → Account → Delete account')
    expect(text).toContain('Last updated: December 2026')
    expect(text).not.toMatch(/Settings → (Download|Delete)/)
    expect(text).not.toMatch(/single session cookie/)
  })
})

describe('one-off notices', () => {
  it('AppLayout shows a notice passed in navigation state', () => {
    expect(read('src/components/layout/AppLayout.jsx')).toMatch(/location\.state\?\.notice/)
  })
})
