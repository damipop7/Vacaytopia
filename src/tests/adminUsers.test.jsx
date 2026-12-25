/**
 * Admin → Users: "Set role" must report whether it saved (row-level security
 * used to filter the update to zero rows while the page showed success), and
 * admins can delete accounts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { updateUserRole, deleteUser, ROLES } from '../lib/adminUsers'

// ── Fake Supabase ────────────────────────────────────────────────────────────
const db = { rows: [], updateResult: null, rpcResult: { error: null }, calls: [] }

function fakeSupabase() {
  return {
    from: (table) => {
      const q = {
        _op: 'select',
        select: () => q,
        order: async () => ({ data: db.rows, error: null }),
        update: (patch) => { q._op = 'update'; q._patch = patch; return q },
        eq: (col, val) => {
          db.calls.push(['eq', table, col, val, q._patch])
          // update(...).eq(...).select(...) resolves with the configured result
          return { select: async () => db.updateResult ?? { data: [{ id: val, ...q._patch }], error: null } }
        },
      }
      return q
    },
    rpc: async (fn, args) => { db.calls.push(['rpc', fn, args]); return db.rpcResult },
  }
}

vi.mock('../lib/supabase', () => ({ supabase: fakeSupabase() }))
vi.mock('../store/authStore', () => ({
  useAuthStore: sel => {
    const state = { user: { id: 'me' }, profile: { role: 'admin' }, loading: false }
    return typeof sel === 'function' ? sel(state) : state
  },
}))

beforeEach(() => {
  db.rows = [
    { id: 'me',  email: 'admin@example.com', first_name: 'Ad', last_name: 'Min', role: 'admin', created_at: '2026-01-01' },
    { id: 'u2',  email: 'pat@example.com',   first_name: 'Pat', last_name: 'Lee', role: 'user',  created_at: '2026-02-01' },
  ]
  db.updateResult = null
  db.rpcResult = { error: null }
  db.calls = []
})

// ── lib/adminUsers ───────────────────────────────────────────────────────────
describe('updateUserRole', () => {
  it('resolves the saved role', async () => {
    expect(await updateUserRole(fakeSupabase(), 'u2', 'guide')).toBe('guide')
  })

  it('throws when the update matched no rows (the old silent failure)', async () => {
    db.updateResult = { data: [], error: null }
    await expect(updateUserRole(fakeSupabase(), 'u2', 'guide')).rejects.toThrow(/not saved/i)
  })

  it('passes database errors through and rejects unknown roles', async () => {
    db.updateResult = { data: null, error: { message: 'Only admins can change roles' } }
    await expect(updateUserRole(fakeSupabase(), 'u2', 'guide')).rejects.toThrow('Only admins can change roles')
    await expect(updateUserRole(fakeSupabase(), 'u2', 'superuser')).rejects.toThrow(/unknown role/i)
  })

  it('offers exactly the roles the database allows', () => {
    expect(ROLES).toEqual(['user', 'guide', 'admin', 'partner'])
  })
})

describe('deleteUser', () => {
  it('calls the admin_delete_user RPC', async () => {
    await deleteUser(fakeSupabase(), 'u2')
    expect(db.calls).toContainEqual(['rpc', 'admin_delete_user', { target: 'u2' }])
  })

  it('explains when the migration is missing', async () => {
    db.rpcResult = { error: { code: 'PGRST202', message: 'Could not find the function public.admin_delete_user(target)' } }
    await expect(deleteUser(fakeSupabase(), 'u2')).rejects.toThrow(/apply migration 034/i)
  })

  it('passes the database reason through (e.g. user has bookings)', async () => {
    db.rpcResult = { error: { code: 'P0001', message: 'This user has 2 booking(s).' } }
    await expect(deleteUser(fakeSupabase(), 'u2')).rejects.toThrow('This user has 2 booking(s).')
  })
})

// ── UsersTab ─────────────────────────────────────────────────────────────────
const { UsersTab } = await import('../pages/AdminPage')

const rowOf = email => screen.getByText(email).closest('tr')

describe('UsersTab', () => {
  it('saves a role and says so', async () => {
    render(<UsersTab />)
    fireEvent.change(within(await waitFor(() => rowOf('pat@example.com'))).getByRole('combobox'), { target: { value: 'guide' } })
    expect(await screen.findByRole('status')).toHaveTextContent('Role saved: guide')
    expect(within(rowOf('pat@example.com')).getByRole('combobox')).toHaveValue('guide')
  })

  it('shows an error and keeps the real role when nothing was saved', async () => {
    db.updateResult = { data: [], error: null }
    render(<UsersTab />)
    fireEvent.change(within(await waitFor(() => rowOf('pat@example.com'))).getByRole('combobox'), { target: { value: 'admin' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/not saved/i)
    expect(within(rowOf('pat@example.com')).getByRole('combobox')).toHaveValue('user')
  })

  it('deletes a user after confirming', async () => {
    render(<UsersTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete pat@example.com' }))
    expect(db.calls.some(c => c[0] === 'rpc')).toBe(false) // nothing yet: needs the confirm
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Deleted pat@example.com')
    expect(db.calls).toContainEqual(['rpc', 'admin_delete_user', { target: 'u2' }])
    expect(screen.queryByText('pat@example.com')).not.toBeInTheDocument()
  })

  it('Cancel backs out without deleting', async () => {
    render(<UsersTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete pat@example.com' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Delete pat@example.com' })).toBeInTheDocument()
    expect(db.calls.some(c => c[0] === 'rpc')).toBe(false)
  })

  it('keeps the row and shows why when deleting fails', async () => {
    db.rpcResult = { error: { code: 'P0001', message: 'This user has 1 booking(s).' } }
    render(<UsersTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete pat@example.com' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This user has 1 booking(s).')
    expect(screen.getByText('pat@example.com')).toBeInTheDocument()
  })

  it('has no delete button on your own row', async () => {
    render(<UsersTab />)
    await screen.findByText('admin@example.com')
    expect(screen.queryByRole('button', { name: 'Delete admin@example.com' })).not.toBeInTheDocument()
    expect(within(rowOf('admin@example.com')).getByText('You')).toBeInTheDocument()
  })
})

// ── Migration 034 ────────────────────────────────────────────────────────────
describe('migration 034_admin_user_management.sql', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase/migrations/034_admin_user_management.sql'), 'utf8')

  it('lets admins update any profile', () => {
    expect(sql).toMatch(/CREATE POLICY "Admins can update any profile"[\s\S]*FOR UPDATE[\s\S]*USING \(public\.is_admin\(\)\)/)
  })

  it('blocks non-admins from changing roles, on update and insert', () => {
    expect(sql).toMatch(/BEFORE INSERT OR UPDATE ON public\.profiles/)
    expect(sql).toMatch(/Only admins can change roles/)
    expect(sql).toMatch(/NEW\.role := 'user'/)
  })

  it('delete RPC is admin-only, refuses self-delete and users with bookings', () => {
    expect(sql).toMatch(/FUNCTION public\.admin_delete_user\(target uuid\)/)
    expect(sql).toMatch(/IF NOT public\.is_admin\(\) THEN/)
    expect(sql).toMatch(/IF target = auth\.uid\(\) THEN/)
    expect(sql).toMatch(/FROM public\.bookings WHERE user_id = target/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.admin_delete_user\(uuid\) FROM PUBLIC, anon/)
  })

  it("the bookings refusal isn't swallowed by the foreign-key handler", () => {
    const bookingsRaise = sql.slice(sql.indexOf('booking(s)'), sql.indexOf('booking(s)') + 200)
    expect(bookingsRaise).not.toMatch(/23503/)
  })
})
