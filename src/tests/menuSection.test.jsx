/** Menu section on the listing page (src/components/experience/MenuSection.jsx). */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

let result
const selects = []
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: table => {
      const q = {
        select: cols => { selects.push([table, cols]); return q },
        eq: () => q,
        maybeSingle: async () => result,
      }
      return q
    },
  },
}))
const { default: MenuSection } = await import('../components/experience/MenuSection')
const { groupMenuItems, limitMenuGroups } = await import('../hooks/useMenu')

const items = Array.from({ length: 15 }, (_, i) => ({
  section: i < 10 ? 'BBQ' : 'Sides', name: `Item ${i + 1}`, description: i === 0 ? 'Slow smoked' : null, price: i === 1 ? 14.5 : 10 + i,
}))

function renderMenu() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><MenuSection experienceId="x1" title="Joe’s" /></QueryClientProvider>)
}

beforeEach(() => { selects.length = 0 })

describe('MenuSection', () => {
  it('shows the price range, grouped items (first 12), PDFs, the menu link and a staleness note', async () => {
    result = { data: {
      menu_url: 'https://joes.test/menu', photo_urls: [], pdf_urls: ['https://joes.test/menu.pdf'],
      items, price_min: 10, price_max: 23.5, fetched_at: '2026-12-24T10:00:00Z',
    }, error: null }
    renderMenu()
    const section = await screen.findByTestId('menu-section')
    expect(screen.getByTestId('menu-range')).toHaveTextContent('Most items $10–$23.50')
    expect(within(section).getByRole('heading', { name: 'BBQ' })).toBeInTheDocument()
    expect(within(section).getByText('Slow smoked')).toBeInTheDocument()
    expect(within(section).getByText('$14.50')).toBeInTheDocument()
    expect(within(section).getAllByRole('listitem')).toHaveLength(12)
    fireEvent.click(screen.getByRole('button', { name: 'Show all 15 items' }))
    expect(within(section).getAllByRole('listitem')).toHaveLength(15)
    expect(screen.getByRole('link', { name: /Menu PDF/ })).toHaveAttribute('href', 'https://joes.test/menu.pdf')
    expect(screen.getByRole('link', { name: /Full menu on their site/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(section).toHaveTextContent('From the restaurant’s own website, December 2026. Prices and items may have changed.')
    expect(selects[0][0]).toBe('experience_menus')
  })

  it('menu photos open full-screen', async () => {
    result = { data: { menu_url: null, photo_urls: ['https://joes.test/m1.jpg', 'https://joes.test/m2.jpg'], pdf_urls: [], items: [], price_min: null, price_max: null, fetched_at: null }, error: null }
    renderMenu()
    fireEvent.click(await screen.findByRole('button', { name: 'Open menu photo 2 of 2' }))
    const dialog = screen.getByRole('dialog', { name: 'Photos of Joe’s menu' })
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', 'https://joes.test/m2.jpg')
    expect(screen.queryByTestId('menu-range')).toBeNull()
  })

  it('drops non-http links (e.g. javascript:) from stored data', async () => {
    result = { data: { menu_url: 'javascript:alert(1)', photo_urls: ['javascript:x'], pdf_urls: ['data:text/html,x'], items: [{ name: 'Brisket', price: 15 }], price_min: null, price_max: null, fetched_at: null }, error: null }
    renderMenu()
    const section = await screen.findByTestId('menu-section')
    expect(within(section).queryAllByRole('link')).toHaveLength(0)
    expect(within(section).queryAllByRole('button')).toHaveLength(0)
    expect(section).toHaveTextContent('Brisket')
  })

  it('renders nothing when there is no menu or the lookup fails', async () => {
    result = { data: null, error: null }
    const { container } = renderMenu()
    await waitFor(() => expect(selects.length).toBe(1))
    expect(container).toBeEmptyDOMElement()
    result = { data: null, error: { message: 'relation "experience_menus" does not exist' } }
    const again = renderMenu()
    await waitFor(() => expect(selects.length).toBe(2))
    expect(again.container).toBeEmptyDOMElement()
  })
})

describe('groupMenuItems', () => {
  it('groups by section in menu order and skips nameless items', () => {
    const g = groupMenuItems([{ section: 'A', name: '1' }, { section: 'B', name: '2' }, { section: 'A', name: '3' }, { section: 'A' }])
    expect(g.map(x => [x.section, x.items.map(i => i.name)])).toEqual([['A', ['1', '3']], ['B', ['2']]])
    expect(groupMenuItems(null)).toEqual([])
  })
  it('limitMenuGroups keeps the first N items across sections', () => {
    const g = [{ section: 'A', items: [1, 2, 3] }, { section: 'B', items: [4, 5] }, { section: 'C', items: [6] }]
    expect(limitMenuGroups(g, 4)).toEqual([{ section: 'A', items: [1, 2, 3] }, { section: 'B', items: [4] }])
    expect(limitMenuGroups(g, Infinity)).toHaveLength(3)
  })
})

describe('migration 038', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase/migrations/038_experience_menus.sql'), 'utf8')
  it('creates experience_menus with public read and no public writes', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.experience_menus/)
    expect(sql).toMatch(/REFERENCES public\.experiences\(id\) ON DELETE CASCADE/)
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/)
    expect(sql).toMatch(/FOR SELECT\s+USING \(true\)/)
    expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/)
    expect(sql).toMatch(/GRANT SELECT ON public\.experience_menus TO anon, authenticated/)
  })
})
