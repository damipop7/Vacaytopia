/**
 * Photos can be clicked and enlarged: PhotoLightbox (full-screen viewer) and the
 * enlarge button on card photos (PhotoCarousel).
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import PhotoLightbox from '../components/ui/PhotoLightbox'
import PhotoCarousel from '../components/cards/PhotoCarousel'

const URLS = ['https://x.test/a.jpg', 'https://x.test/b.jpg', 'https://x.test/c.jpg']

describe('PhotoLightbox', () => {
  it('shows the starting photo with a counter, and cycles with buttons and arrow keys', () => {
    render(<PhotoLightbox urls={URLS} startIndex={1} alt="Joe's BBQ" onClose={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: "Photos of Joe's BBQ" })
    const img = () => within(dialog).getByRole('img')
    expect(img()).toHaveAttribute('src', URLS[1])
    expect(dialog).toHaveTextContent('2 / 3')

    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(img()).toHaveAttribute('src', URLS[2])
    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))
    expect(img()).toHaveAttribute('src', URLS[0]) // wraps around
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(img()).toHaveAttribute('src', URLS[2])
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(img()).toHaveAttribute('src', URLS[0])
  })

  it('swipes left/right on touch', () => {
    render(<PhotoLightbox urls={URLS} alt="x" onClose={() => {}} />)
    const dialog = screen.getByTestId('photo-lightbox')
    fireEvent.touchStart(dialog, { touches: [{ clientX: 300 }] })
    fireEvent.touchEnd(dialog, { changedTouches: [{ clientX: 100 }] })
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', URLS[1])
  })

  it('closes on Esc, the X button and a backdrop click, but not a click on the photo', () => {
    const onClose = vi.fn()
    render(<PhotoLightbox urls={URLS} alt="x" onClose={onClose} />)
    fireEvent.click(within(screen.getByTestId('photo-lightbox')).getByRole('img'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Close photos' }))
    fireEvent.click(screen.getByTestId('photo-lightbox'))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('moves focus to Close, locks page scroll, and restores both on close', () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const { unmount } = render(<PhotoLightbox urls={URLS} alt="x" onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Close photos' })).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
    unmount()
    expect(document.body.style.overflow).toBe('')
    expect(opener).toHaveFocus()
    opener.remove()
  })

  it('drops photos that fail to load, and closes when none are left', () => {
    const onClose = vi.fn()
    render(<PhotoLightbox urls={URLS.slice(0, 2)} alt="x" onClose={onClose} />)
    const dialog = screen.getByTestId('photo-lightbox')
    fireEvent.error(within(dialog).getByRole('img'))
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', URLS[1])
    expect(screen.queryByRole('button', { name: 'Next photo' })).toBeNull() // one left: no arrows
    fireEvent.error(within(dialog).getByRole('img'))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('PhotoCarousel enlarge button', () => {
  it('opens the lightbox without triggering the card link underneath', () => {
    const cardClick = vi.fn()
    render(
      <div onClick={cardClick}>
        <PhotoCarousel urls={URLS} alt="Joe's BBQ" />
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: "Enlarge photos of Joe's BBQ" }))
    expect(cardClick).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: "Photos of Joe's BBQ" })).toHaveTextContent('1 / 3')
    fireEvent.click(screen.getByRole('button', { name: 'Close photos' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
