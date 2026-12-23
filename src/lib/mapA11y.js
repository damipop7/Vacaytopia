// MapLibre gives every Marker role="button" and aria-label="Map marker" unless it
// already has them — including the two its GeolocateControl adds for "you are here".
// Neither does anything when tapped, so screen readers announced two useless
// buttons and the location dot sat on top of a "marker" nobody could reach.

export const USER_LOCATION_LABEL = 'Your location'

export function labelUserLocation(root) {
  if (!root) return
  for (const dot of root.querySelectorAll('.maplibregl-user-location-dot')) {
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', USER_LOCATION_LABEL)
  }
  // Decorative. role is set (not removed) so a later Marker.addTo() keeps it.
  for (const circle of root.querySelectorAll('.maplibregl-user-location-accuracy-circle')) {
    circle.setAttribute('role', 'presentation')
    circle.setAttribute('aria-hidden', 'true')
    circle.removeAttribute('aria-label')
  }
}
