import { describe, it, expect } from 'vitest'
import { labelUserLocation, USER_LOCATION_LABEL } from '../lib/mapA11y'

// What MapLibre's Marker.addTo() leaves on the GeolocateControl's two elements
function maplibreMarkers() {
  const root = document.createElement('div')
  root.innerHTML = `
    <div class="maplibregl-user-location-accuracy-circle maplibregl-marker" role="button" aria-label="Map marker"></div>
    <div class="maplibregl-user-location-dot maplibregl-marker" role="button" aria-label="Map marker"></div>
    <div class="maplibregl-marker" role="button" aria-label="Map marker"></div>`
  return root
}

describe('labelUserLocation', () => {
  it('turns the location dot into a labelled image', () => {
    const root = maplibreMarkers()
    labelUserLocation(root)
    const dot = root.querySelector('.maplibregl-user-location-dot')
    expect(dot.getAttribute('role')).toBe('img')
    expect(dot.getAttribute('aria-label')).toBe(USER_LOCATION_LABEL)
  })

  it('hides the decorative accuracy circle, keeping a role so MapLibre does not re-add "button"', () => {
    const root = maplibreMarkers()
    labelUserLocation(root)
    const circle = root.querySelector('.maplibregl-user-location-accuracy-circle')
    expect(circle.getAttribute('aria-hidden')).toBe('true')
    expect(circle.getAttribute('role')).toBe('presentation')
    expect(circle.hasAttribute('aria-label')).toBe(false)
  })

  it('leaves other markers alone and tolerates a missing root', () => {
    const root = maplibreMarkers()
    labelUserLocation(root)
    expect(root.querySelectorAll('[aria-label="Map marker"]')).toHaveLength(1)
    expect(() => labelUserLocation(null)).not.toThrow()
  })
})
