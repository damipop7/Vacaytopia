/**
 * The card opens its listing through a link stretched over the whole card.
 * Badges drawn above that link must let clicks through, or they become dead spots.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../hooks/useWishlist', () => ({
  useWishlist: () => ({ isSaved: () => false, toggleSave: vi.fn(), isSaving: false }),
}))

import ExperienceCard from '../components/cards/ExperienceCard'

const exp = { id: 'e1', title: 'Joe’s KC', city: 'Kansas City', category: 'Food & Drink', rating: 4.6 }

function renderCard() {
  return render(<MemoryRouter><ExperienceCard experience={exp} /></MemoryRouter>)
}

describe('ExperienceCard', () => {
  it('has one link to the listing, which carries the title', () => {
    renderCard()
    const link = screen.getByRole('link', { name: 'Joe’s KC' })
    expect(link.getAttribute('href')).toBe('/experience/e1')
  })

  it('badges above the link let clicks through', () => {
    const { container } = render(
      <MemoryRouter><ExperienceCard experience={{ ...exp, is_sponsored: true }} distanceMi={0.3} /></MemoryRouter>
    )
    const badges = [...container.querySelectorAll('.z-10')].filter(el => !el.closest('a, button') && el.tagName !== 'BUTTON')
    expect(badges.length).toBeGreaterThanOrEqual(2) // sponsored + distance
    for (const b of badges) expect(b.className).toContain('pointer-events-none')
  })

  it('"For You" badge lets clicks through too', () => {
    render(<MemoryRouter><ExperienceCard experience={{ ...exp, _score: 80 }} showForYou /></MemoryRouter>)
    const badge = screen.getByText(/For you/i)
    expect(badge.className).toContain('pointer-events-none')
  })
})
