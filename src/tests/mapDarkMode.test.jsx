import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { MAP_THEMES, MAP_THEME_KEY, initialMapDark, applyBaseTheme, themeFor } from '../lib/mapTheme'

// A stand-in for maplibre's Map: records what the explorer asks of it (jsdom has no WebGL)
const maps = []
vi.mock('maplibre-gl', () => {
  class FakeMap {
    constructor(opts) {
      this.opts = opts; this.handlers = {}; this.onceHandlers = {}; this.layers = new Map(); this.sources = new Map()
      this.styles = [opts.style]; this.paint = []; this.states = []
      this.baseLayers = [{ id: 'background', type: 'background' }, { id: 'building', type: 'fill' }, { id: 'labels', type: 'symbol' }]
      maps.push(this)
    }
    on(ev, a, b) { (this.handlers[ev] ||= []).push(b || a); return this }
    once(ev, fn) { (this.onceHandlers[ev] ||= []).push(fn); return this }
    fire(ev) {
      for (const f of this.handlers[ev] || []) f({})
      const once = this.onceHandlers[ev] || []; this.onceHandlers[ev] = []
      for (const f of once) f({})
    }
    addControl() {}
    getStyle() { return { layers: [...this.baseLayers, ...this.layers.values()] } }
    getLayer(id) { return this.baseLayers.find(l => l.id === id) || this.layers.get(id) }
    setLayoutProperty() {}
    setPaintProperty(id, prop, value) { this.paint.push([id, prop, value]) }
    addLayer(l) { this.layers.set(l.id, l) }
    addSource(id, s) { this.sources.set(id, { ...s, setData: d => { this.sources.get(id).data = d } }) }
    getSource(id) { return this.sources.get(id) }
    setFeatureState(f, s) { this.states.push([f, s]) }
    setStyle(url) { this.styles.push(url); this.layers.clear(); this.sources.clear(); this.states = [] }
    flyTo() {} easeTo() {} jumpTo() {} stop() {}
    getZoom() { return 12 }
    getCanvas() { return { style: {} } }
    queryRenderedFeatures() { return [] }
    remove() {}
  }
  class Ctrl { on() {} }
  return { default: { Map: FakeMap, NavigationControl: Ctrl, GeolocateControl: Ctrl } }
})

import CityExplorer3D from '../components/explore/CityExplorer3D'

const EXP = [{ id: 'e1', name: 'Loose Park', category: 'outdoor_free', lat: 39.0306, lng: -94.5958 }]

function setup() {
  render(<MemoryRouter><CityExplorer3D experiences={EXP} /></MemoryRouter>)
  const map = maps.at(-1)
  act(() => map.fire('load'))
  return map
}

beforeEach(() => {
  maps.length = 0
  localStorage.clear()
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})

describe('map themes', () => {
  it('uses the free OpenFreeMap styles, light and dark', () => {
    expect(MAP_THEMES.light.style).toBe('https://tiles.openfreemap.org/styles/positron')
    expect(MAP_THEMES.dark.style).toBe('https://tiles.openfreemap.org/styles/dark')
    expect(themeFor(true)).toBe(MAP_THEMES.dark)
  })

  it('tints the dark map navy, not grey-black', () => {
    expect(MAP_THEMES.dark.base.background['background-color']).toBe('#0A1530')
    expect(MAP_THEMES.dark.pointStroke).toBe('#0D1B3E') // white rings would glare on dark
    expect(MAP_THEMES.dark.buildings).toHaveLength(MAP_THEMES.light.buildings.length)
  })

  it('starts from the saved choice, else the device setting', () => {
    const store = v => ({ getItem: () => v })
    expect(initialMapDark(store('dark'), () => ({ matches: false }))).toBe(true)
    expect(initialMapDark(store('light'), () => ({ matches: true }))).toBe(false)
    expect(initialMapDark(store(null), () => ({ matches: true }))).toBe(true)
    expect(initialMapDark(store(null), () => ({ matches: false }))).toBe(false)
    expect(initialMapDark({ getItem() { throw new Error('blocked') } }, () => ({ matches: true }))).toBe(true)
  })

  it('recolours only layers the style has', () => {
    const map = { getLayer: id => id === 'water', setPaintProperty: vi.fn() }
    applyBaseTheme(map, MAP_THEMES.dark)
    expect(map.setPaintProperty).toHaveBeenCalledWith('water', 'fill-color', '#0F2B57')
    expect(map.setPaintProperty.mock.calls.every(([id]) => id === 'water')).toBe(true)
  })
})

describe('3D explorer dark mode', () => {
  it('opens light by default with a toggle', () => {
    const map = setup()
    expect(map.opts.style).toBe(MAP_THEMES.light.style)
    expect(screen.getByTestId('city-explorer')).toHaveAttribute('data-theme', 'light')
    expect(screen.getByRole('button', { name: 'Dark map' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('opens dark when the device is in dark mode', () => {
    window.matchMedia = vi.fn(() => ({ matches: true }))
    const map = setup()
    expect(map.opts.style).toBe(MAP_THEMES.dark.style)
    expect(map.getLayer('vt-buildings').paint['fill-extrusion-color']).toEqual(
      expect.arrayContaining(MAP_THEMES.dark.buildings))
  })

  it('switches style, keeps Vtopia layers and data, and remembers the choice', () => {
    const map = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Dark map' }))
    expect(map.styles.at(-1)).toBe(MAP_THEMES.dark.style)
    act(() => map.fire('style.load'))
    for (const id of ['vt-buildings', 'vt-district-fill', 'vt-points', 'vt-route-line', 'vt-route-stops']) {
      expect(map.getLayer(id), id).toBeTruthy()
    }
    expect(map.getSource('vt-points').data.features.map(f => f.properties.id)).toEqual(['e1'])
    expect(map.paint).toContainEqual(['background', 'background-color', '#0A1530'])
    expect(screen.getByTestId('city-explorer')).toHaveAttribute('data-theme', 'dark')
    expect(localStorage.getItem(MAP_THEME_KEY)).toBe('dark')

    fireEvent.click(screen.getByRole('button', { name: 'Dark map' }))
    expect(map.styles.at(-1)).toBe(MAP_THEMES.light.style)
    expect(localStorage.getItem(MAP_THEME_KEY)).toBe('light')
  })

  it('styles the chips and map controls for dark', () => {
    const css = readFileSync('src/styles/index.css', 'utf8')
    expect(css).toMatch(/\.vt-explorer\[data-theme='dark'\] \.explore-chip/)
    expect(css).toMatch(/\.vt-explorer\[data-theme='dark'\] \.maplibregl-ctrl-group/)
  })
})

describe('dark map details', () => {
  it('recolours black runways and fades the district cards into navy', () => {
    expect(MAP_THEMES.dark.base['aeroway-runway']['line-color']).not.toBe('#000')
    const src = readFileSync('src/components/explore/CityExplorer3D.jsx', 'utf8')
    expect(src).toMatch(/dark \? 'from-\[#0A1530\]\/90' : 'from-white\/90'/)
  })
})

describe('3D map category filter', () => {
  it('shows only the chosen category’s pins', () => {
    render(<MemoryRouter><CityExplorer3D experiences={[
      ...EXP,
      { id: 'e2', name: 'Bar', title: 'Green Lady Lounge', category: 'Nightlife', lat: 39.0907, lng: -94.5828 },
    ]} /></MemoryRouter>)
    const map = maps.at(-1)
    act(() => map.fire('load'))
    const pinIds = () => map.getSource('vt-points').data.features.map(f => f.properties.id)
    expect(pinIds()).toEqual(['e1', 'e2'])
    fireEvent.change(screen.getByLabelText('Show category'), { target: { value: 'Nightlife' } })
    expect(pinIds()).toEqual(['e2'])
    fireEvent.change(screen.getByLabelText('Show category'), { target: { value: 'all' } })
    expect(pinIds()).toEqual(['e1', 'e2'])
  })
})
