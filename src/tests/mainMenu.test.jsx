import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let authState = { user: null, profile: null, signOut: vi.fn() }
vi.mock('../store/authStore', () => ({ useAuthStore: () => authState }))
vi.mock('../hooks/useWishlist', () => ({ useWishlist: () => ({ savedIds: new Set() }) }))
vi.mock('../components/ui/LanguageSelector', () => ({ default: () => null }))
vi.mock('../components/layout/BottomNav', () => ({ default: () => null }))

import AppLayout from '../components/layout/AppLayout'

function menu() {
  render(<MemoryRouter><AppLayout /></MemoryRouter>)
  return within(screen.getByTestId('main-menu')).getAllByRole('link')
}

describe('main menu', () => {
  it('reads Browse, For You, 3D Map, Interests, AI Itinerary', () => {
    const links = menu()
    expect(links.map(a => a.textContent.trim())).toEqual(['Browse', 'For You', '3D Map', 'Interests', 'AI Itinerary'])
    expect(links.map(a => a.getAttribute('href'))).toEqual(['/browse', '/feed', '/explore', '/interests', '/itinerary'])
  })

  it('has no icon next to AI Itinerary', () => {
    const ai = menu().find(a => a.textContent.trim() === 'AI Itinerary')
    expect(ai.querySelector('svg')).toBeNull()
  })

  it('is the same signed in', () => {
    authState = { user: { id: 'u1', email: 'a@b.c' }, profile: { first_name: 'A' }, signOut: vi.fn() }
    expect(menu().map(a => a.textContent.trim())).toEqual(['Browse', 'For You', '3D Map', 'Interests', 'AI Itinerary'])
    authState = { user: null, profile: null, signOut: vi.fn() }
  })
})
