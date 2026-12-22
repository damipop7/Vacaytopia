import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { forwardRef, useImperativeHandle, Suspense } from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const prefetchExplore = vi.fn()
vi.mock('../hooks/useExploreExperiences', () => ({ prefetchExplore: (...a) => prefetchExplore(...a) }))
const startHandoff = vi.fn()
vi.mock('../lib/handoff', () => ({ startHandoff: (...a) => startHandoff(...a) }))

const pov = vi.fn()
vi.mock('react-globe.gl', () => ({
  default: forwardRef(function FakeGlobe({ pointsData, onPointClick }, ref) {
    useImperativeHandle(ref, () => ({ pointOfView: pov, getScreenCoords: () => ({ x: 300, y: 200 }), controls: () => ({ autoRotate: true, addEventListener() {} }) }))
    return pointsData.map(p => <button key={p.id} onClick={() => onPointClick(p)}>pin {p.name}</button>)
  }),
}))

import VtopiaGlobe, { DIVE_DURATION, EXPLORE_PATH, REVEAL_LEAD } from '../components/ui/VtopiaGlobe'
import { GLOBE_HANDOFF_CAMERA, KC_OVERVIEW_CAMERA } from '../lib/districts'

function ExploreProbe() {
  const { state } = useLocation()
  return <div>explore page fromGlobe={String(!!state?.fromGlobe)}</div>
}

function setup(onCitySelect = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Suspense fallback={null}><VtopiaGlobe onCitySelect={onCitySelect} /></Suspense>} />
        <Route path={EXPLORE_PATH} element={<ExploreProbe />} />
      </Routes>
    </MemoryRouter>
    </QueryClientProvider>,
  )
  return onCitySelect
}

beforeEach(() => {
  pov.mockClear(); prefetchExplore.mockClear(); startHandoff.mockClear()
  globalThis.ResizeObserver ??= class { observe() {} disconnect() {} }
  window.matchMedia = vi.fn(() => ({ matches: false }))
})
afterEach(() => vi.useRealTimers())

describe('home globe → 3D explorer', () => {
  it('clicking the Kansas City pin flies in, dives, then opens /explore', async () => {
    const onCitySelect = setup()
    const pin = await screen.findByRole('button', { name: /pin Kansas City/ })
    vi.useFakeTimers()
    fireEvent.click(pin)
    expect(onCitySelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'kansas-city' }))
    expect(pov).toHaveBeenLastCalledWith(expect.objectContaining({ altitude: 1.4 }), 1200)

    // the 3D map's code + listings start downloading immediately
    expect(prefetchExplore).toHaveBeenCalledTimes(1)

    act(() => vi.advanceTimersByTime(1200))
    expect(pov).toHaveBeenLastCalledWith(expect.objectContaining({ altitude: 0.25 }), DIVE_DURATION)
    expect(screen.queryByText(/explore page/)).toBeNull()

    // the circular reveal opens from the pin shortly before the page swaps
    act(() => vi.advanceTimersByTime(DIVE_DURATION - REVEAL_LEAD))
    expect(startHandoff).toHaveBeenCalledWith(expect.objectContaining({ x: 300, y: 200, label: 'Kansas City' }))
    expect(screen.queryByText(/explore page/)).toBeNull()

    act(() => vi.advanceTimersByTime(REVEAL_LEAD))
    expect(screen.getByText('explore page fromGlobe=true')).toBeInTheDocument()
  })

  it('skips the animation with reduced motion', async () => {
    window.matchMedia = vi.fn(() => ({ matches: true }))
    setup()
    const pin = await screen.findByRole('button', { name: /pin Kansas City/ })
    vi.useFakeTimers()
    fireEvent.click(pin)
    expect(pov).toHaveBeenLastCalledWith(expect.anything(), 0)
    act(() => vi.advanceTimersByTime(0))
    expect(screen.getByText('explore page fromGlobe=true')).toBeInTheDocument()
  })

  it('the 3D map starts above KC, higher than its overview, to continue the dive', () => {
    expect(GLOBE_HANDOFF_CAMERA.zoom).toBeLessThan(KC_OVERVIEW_CAMERA.zoom)
    expect(GLOBE_HANDOFF_CAMERA.pitch).toBe(0)
  })
})
