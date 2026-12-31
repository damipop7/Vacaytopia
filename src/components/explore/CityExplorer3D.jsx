import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import maplibregl from 'maplibre-gl'
import { labelUserLocation } from '../../lib/mapA11y'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Play, Pause, Layers, Moon, Sun, Navigation, X, Plus, Check, MapPin, Route, ExternalLink, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { matchesFilters, countActiveFilters, PRICE_LEVELS, RATING_OPTIONS, EMPTY_FILTERS } from '../../lib/experienceFilters'
import { isOpenNow } from '../../lib/openingHours'
import { filtersToParams, paramsToFilters, mergeFilterParams } from '../../lib/filterParams'
import {
  KC_DISTRICTS, KC_OVERVIEW_CAMERA, GLOBE_HANDOFF_CAMERA, getDistrict, groupByDistrict, districtFor,
  districtCamera, fractionalIndex, interpolateCamera, easeInOutCubic,
} from '../../lib/districts'
import { endHandoff } from '../../lib/handoff'
import { buildSpatialIndex, nearby, planRoute, googleMapsDirectionsUrl, formatLeg } from '../../lib/proximity'
import {
  experiencesToGeoJSON, districtsToGeoJSON, routeToGeoJSON, categoryColorExpression, GOLD, BLUE,
} from '../../lib/exploreGeo'
import { vibeTagLabel, topVibeTags } from '../../lib/vibeTags'
import { formatDistance } from '../../lib/geo'
import { experiencePhoto } from '../../lib/photos'
import { themeFor, initialMapDark, saveMapDark, applyBaseTheme } from '../../lib/mapTheme'

const TOUR_MS = 7000
// Fly-tos pick their own duration from distance: nearby districts are a short
// glide, far ones a longer arc. Lower speed = slower, calmer.
const FLY = { speed: 0.7, curve: 1.45, essential: true }
const SETTLE_MS = 160       // carousel counts as "stopped" after this long without scrolling
const WHEEL_STEP_MS = 450   // one district per mouse-wheel notch, at most this often
const MAX_STOPS = 10

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function addVtopiaLayers(map, data, theme) {
  applyBaseTheme(map, theme)
  const firstSymbol = map.getStyle().layers.find(l => l.type === 'symbol')?.id

  // 3D buildings, tinted by height in Vtopia blue
  if (map.getLayer('building')) map.setLayoutProperty('building', 'visibility', 'none')
  map.addLayer({
    id: 'vt-buildings', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13,
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5],
        ...theme.buildings],
      'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
      'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
      'fill-extrusion-opacity': theme.buildingOpacity,
    },
  }, firstSymbol)

  map.addSource('vt-districts', { type: 'geojson', data: data.districts, generateId: true })
  map.addLayer({ id: 'vt-district-fill', type: 'fill', source: 'vt-districts',
    paint: { 'fill-color': GOLD, 'fill-opacity': ['case', ['boolean', ['feature-state', 'active'], false], theme.districtFill[1], theme.districtFill[0]] } }, firstSymbol)
  map.addLayer({ id: 'vt-district-line', type: 'line', source: 'vt-districts',
    paint: { 'line-color': GOLD, 'line-width': ['case', ['boolean', ['feature-state', 'active'], false], 2.5, 1], 'line-dasharray': [2, 2] } }, firstSymbol)

  map.addSource('vt-route', { type: 'geojson', data: data.route })
  map.addLayer({ id: 'vt-route-line', type: 'line', source: 'vt-route', filter: ['==', ['get', 'kind'], 'line'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': GOLD, 'line-width': 4, 'line-dasharray': [1.5, 1.2] } })

  map.addSource('vt-points', { type: 'geojson', data: data.points, promoteId: 'id' })
  map.addLayer({ id: 'vt-points', type: 'circle', source: 'vt-points',
    paint: {
      'circle-color': categoryColorExpression(),
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 14, 5, 17, 9],
      'circle-stroke-color': ['case',
        ['boolean', ['feature-state', 'selected'], false], GOLD,
        ['boolean', ['feature-state', 'nearby'], false], theme.nearbyStroke, theme.pointStroke],
      'circle-stroke-width': ['case',
        ['boolean', ['feature-state', 'selected'], false], 4,
        ['boolean', ['feature-state', 'nearby'], false], 3, 1.2],
    } })

  map.addLayer({ id: 'vt-route-stops', type: 'circle', source: 'vt-route', filter: ['==', ['get', 'kind'], 'stop'],
    paint: { 'circle-color': GOLD, 'circle-radius': 11, 'circle-stroke-color': theme.stopStroke, 'circle-stroke-width': 2 } })
  map.addLayer({ id: 'vt-route-numbers', type: 'symbol', source: 'vt-route', filter: ['==', ['get', 'kind'], 'stop'],
    layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true },
    paint: { 'text-color': '#0D1B3E' } })
}

const MAP_CATEGORIES = [
  { value: 'all', label: 'All categories' },
  { value: 'Food & Drink', label: 'Food & Drink' },
  { value: 'Nightlife', label: 'Nightlife' },
  { value: 'Arts & Culture', label: 'Arts' },
  { value: 'Outdoors', label: 'Outdoors' },
  { value: 'Sports', label: 'Sports' },
  { value: 'Wellness', label: 'Wellness' },
]

export default function CityExplorer3D({ experiences: allExperiences, introFromGlobe = false }) {
  // Filters (category, price, rating, open now): the map's pins, district lists and
  // nearby picks all follow them. They're in the URL too, like Browse, so a filtered
  // map can be shared or refreshed.
  const [searchParams, setSearchParams] = useSearchParams()
  const [fromUrl] = useState(() => paramsToFilters(searchParams))
  const [category, setCategory] = useState(fromUrl?.category ?? 'all')
  const [filters, setFilters] = useState(fromUrl?.filters ?? EMPTY_FILTERS)
  const [openNow, setOpenNow] = useState(fromUrl?.openNow ?? false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilterCount = countActiveFilters(filters) + (openNow ? 1 : 0)
  const experiences = useMemo(
    () => allExperiences.filter(e => (category === 'all' || e.category === category)
      && matchesFilters(e, filters) && (!openNow || isOpenNow(e.hours) === true)),
    [allExperiences, category, filters, openNow],
  )
  useEffect(() => {
    const next = mergeFilterParams(searchParams, filtersToParams({ category, filters, openNow }))
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
  }, [category, filters, openNow, searchParams, setSearchParams])
  const togglePrice = v => setFilters(f => ({ ...f, prices: f.prices.includes(v) ? f.prices.filter(p => p !== v) : [...f.prices, v] }))
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const carouselRef = useRef(null)
  const programmaticScroll = useRef(false)
  const is3DRef = useRef(true)
  const stateRef = useRef({ selectedId: null, nearbyIds: [], activeDistrict: null })

  const [ready, setReady] = useState(false)
  const [activeDistrict, setActiveDistrict] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [stops, setStops] = useState([]) // experience ids in the route
  const [touring, setTouring] = useState(false)
  const [is3D, setIs3D] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [dark, setDark] = useState(() => initialMapDark())
  const darkRef = useRef(dark)
  const liveData = useRef({ experiences: [], stops: [] }) // what the map shows, for a style swap

  const byId = useMemo(() => new Map(allExperiences.map(e => [e.id, e])), [allExperiences]) // route stops keep any category
  const index = useMemo(() => buildSpatialIndex(experiences), [experiences])
  const grouped = useMemo(() => groupByDistrict(experiences), [experiences])
  const selected = selectedId ? byId.get(selectedId) : null
  const selectedNearby = useMemo(() => (selected ? nearby(index, selected, { maxStreetMi: 0.75, k: 6 }) : []), [index, selected])
  const route = useMemo(() => planRoute(stops.map(id => byId.get(id)).filter(Boolean)), [stops, byId])
  const routeMode = route.legs.some(l => l.mode === 'drive') ? 'driving' : 'walking'

  // ── map setup ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: themeFor(darkRef.current).style,
      ...(introFromGlobe && !prefersReducedMotion() ? GLOBE_HANDOFF_CAMERA : KC_OVERVIEW_CAMERA),
      maxPitch: 70,
      attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    const geolocate = new maplibregl.GeolocateControl({ trackUserLocation: false, showAccuracyCircle: false })
    map.addControl(geolocate, 'top-right')
    geolocate.on('geolocate', () => labelUserLocation(containerRef.current))

    map.on('load', () => {
      addVtopiaLayers(map, {
        districts: districtsToGeoJSON(),
        points: experiencesToGeoJSON([]),
        route: routeToGeoJSON([]),
      }, themeFor(darkRef.current))
      map.on('click', 'vt-points', e => {
        const id = e.features?.[0]?.properties?.id
        if (id) { setTouring(false); setSelectedId(id); setPanelOpen(true) }
      })
      map.on('click', 'vt-district-fill', e => {
        if (map.queryRenderedFeatures(e.point, { layers: ['vt-points'] }).length) return
        const slug = e.features?.[0]?.properties?.slug
        if (slug) { setTouring(false); setSelectedId(null); setActiveDistrict(slug); setPanelOpen(true) }
      })
      for (const layer of ['vt-points', 'vt-district-fill']) {
        map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer' })
        map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = '' })
      }
      // Any direct map gesture stops the guided tour
      for (const ev of ['mousedown', 'touchstart', 'wheel']) map.on(ev, () => setTouring(false))
      if (introFromGlobe) {
        // Wait for the first fully drawn frame (or 1.5 s), then fade the globe's
        // overlay away while the camera drops from orbit into the tilted city.
        let started = false
        const begin = () => {
          if (started) return
          started = true
          endHandoff()
          if (!prefersReducedMotion()) {
            map.flyTo({ ...KC_OVERVIEW_CAMERA, duration: 3800, curve: 1.3, easing: easeInOutCubic, essential: true })
          }
        }
        map.once('idle', begin)
        setTimeout(begin, 1500)
      }
      setReady(true)
    })
    return () => { map.remove(); mapRef.current = null }
    // introFromGlobe only matters for the first camera; the map is created once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // points data
  useEffect(() => {
    if (!ready) return
    liveData.current.experiences = experiences
    mapRef.current.getSource('vt-points')?.setData(experiencesToGeoJSON(experiences))
  }, [ready, experiences])

  // selection + nearby highlight (feature-state)
  useEffect(() => {
    if (!ready) return
    const map = mapRef.current
    const prev = stateRef.current
    if (prev.selectedId) map.setFeatureState({ source: 'vt-points', id: prev.selectedId }, { selected: false })
    for (const id of prev.nearbyIds) map.setFeatureState({ source: 'vt-points', id }, { nearby: false })
    const nearbyIds = selectedNearby.map(n => n.experience.id)
    if (selectedId) map.setFeatureState({ source: 'vt-points', id: selectedId }, { selected: true })
    for (const id of nearbyIds) map.setFeatureState({ source: 'vt-points', id }, { nearby: true })
    stateRef.current = { ...stateRef.current, selectedId, nearbyIds }

    if (selected) {
      map.flyTo({ center: [Number(selected.lng), Number(selected.lat)], zoom: Math.max(map.getZoom(), 16.2),
        pitch: is3D ? 60 : 0, ...FLY, ...(prefersReducedMotion() ? { duration: 0 } : {}) })
    }
  }, [ready, selectedId, selected, selectedNearby, is3D])

  // active district highlight + fly-to
  useEffect(() => {
    if (!ready) return
    const map = mapRef.current
    const prev = stateRef.current.activeDistrict
    if (prev) map.setFeatureState({ source: 'vt-districts', id: KC_DISTRICTS.findIndex(d => d.slug === prev) }, { active: false })
    stateRef.current.activeDistrict = activeDistrict
    const d = getDistrict(activeDistrict)
    if (!d) return
    map.setFeatureState({ source: 'vt-districts', id: KC_DISTRICTS.findIndex(x => x.slug === d.slug) }, { active: true })
    // When the carousel was scrubbed, the camera is already there
    const scrubbed = stateRef.current.scrubbed
    stateRef.current.scrubbed = false
    if (!stateRef.current.selectedId && !scrubbed) {
      map.flyTo({ center: d.center, ...d.camera, pitch: is3D ? d.camera.pitch : 0, ...FLY,
        ...(prefersReducedMotion() ? { duration: 0 } : {}) })
    }
  }, [ready, activeDistrict, is3D])

  useEffect(() => { is3DRef.current = is3D }, [is3D])

  // route line
  useEffect(() => {
    if (!ready) return
    liveData.current.stops = route.stops
    mapRef.current.getSource('vt-route')?.setData(routeToGeoJSON(route.stops))
  }, [ready, route])

  // light/dark: swap the base style, then put Vtopia's layers, data and highlights back
  // (the camera stays where it is)
  useEffect(() => {
    if (darkRef.current === dark) return
    darkRef.current = dark
    saveMapDark(dark)
    const map = mapRef.current
    if (!map) return
    const theme = themeFor(dark)
    map.setStyle(theme.style, { diff: false })
    map.once('style.load', () => {
      if (mapRef.current !== map) return
      addVtopiaLayers(map, {
        districts: districtsToGeoJSON(),
        points: experiencesToGeoJSON(liveData.current.experiences),
        route: routeToGeoJSON(liveData.current.stops),
      }, theme)
      const { selectedId: sel, nearbyIds, activeDistrict: act } = stateRef.current
      if (sel) map.setFeatureState({ source: 'vt-points', id: sel }, { selected: true })
      for (const id of nearbyIds) map.setFeatureState({ source: 'vt-points', id }, { nearby: true })
      const di = KC_DISTRICTS.findIndex(d => d.slug === act)
      if (di >= 0) map.setFeatureState({ source: 'vt-districts', id: di }, { active: true })
    })
  }, [dark])

  // keep the carousel's centered card in sync with the active district
  useEffect(() => {
    const el = carouselRef.current?.querySelector(`[data-slug="${activeDistrict}"]`)
    if (!el) return
    if (stateRef.current.scrubbing) return // the visitor is scrolling it themselves
    const box = carouselRef.current
    programmaticScroll.current = true
    const release = () => { programmaticScroll.current = false }
    box.addEventListener('scrollend', release, { once: true })
    const t = setTimeout(release, 1200) // browsers without scrollend, or no scroll needed
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
    return () => { clearTimeout(t); box.removeEventListener('scrollend', release) }
  }, [activeDistrict])

  // guided tour: fly district to district
  useEffect(() => {
    if (!touring) return
    const t = setInterval(() => {
      setSelectedId(null)
      setActiveDistrict(cur => {
        const i = KC_DISTRICTS.findIndex(d => d.slug === cur)
        return KC_DISTRICTS[(i + 1) % KC_DISTRICTS.length].slug
      })
    }, TOUR_MS)
    return () => clearInterval(t)
  }, [touring])

  // Scrubbing the carousel drives the camera continuously: halfway between two
  // cards puts the camera halfway along an arc between those districts. When
  // scrolling stops (and the card snaps), that district becomes active.
  const scrollTimer = useRef(null)
  const scrollFrame = useRef(0)
  const onCarouselScroll = useCallback(() => {
    if (programmaticScroll.current) return
    const box = carouselRef.current
    const map = mapRef.current
    if (!box || !map) return
    stateRef.current.scrubbing = true
    cancelAnimationFrame(scrollFrame.current)
    scrollFrame.current = requestAnimationFrame(() => {
      const centers = [...box.querySelectorAll('[data-slug]')].map(c => c.offsetLeft + c.offsetWidth / 2)
      const f = fractionalIndex(centers, box.scrollLeft + box.clientWidth / 2)
      const i = Math.min(Math.floor(f), KC_DISTRICTS.length - 2)
      const cam = interpolateCamera(districtCamera(KC_DISTRICTS[i]), districtCamera(KC_DISTRICTS[i + 1]), f - i,
        { arc: !prefersReducedMotion() })
      if (!is3DRef.current) cam.pitch = 0
      map.stop()
      map.jumpTo(cam)
      stateRef.current.lastFraction = f
    })
    if (stateRef.current.selectedId) setSelectedId(null)
    setTouring(false)
    clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(() => {
      stateRef.current.scrubbing = false
      const f = stateRef.current.lastFraction ?? 0
      const d = KC_DISTRICTS[Math.round(f)]
      if (!d) return
      // stopped between cards (e.g. no snapping): glide the rest of the way in
      if (Math.abs(f - Math.round(f)) > 0.01) {
        map.easeTo({ ...districtCamera(d), pitch: is3DRef.current ? d.camera.pitch : 0, duration: 600, easing: easeInOutCubic })
      }
      if (d.slug !== stateRef.current.activeDistrict) {
        stateRef.current.scrubbed = true
        setActiveDistrict(d.slug)
        setPanelOpen(true)
      }
    }, SETTLE_MS)
  }, [])

  // A vertical mouse wheel over the carousel steps one district per notch
  // (trackpads and touch scroll it natively and scrub the camera).
  useEffect(() => {
    const box = carouselRef.current
    if (!box) return
    let last = 0
    const onWheel = e => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      const now = Date.now()
      if (now - last < WHEEL_STEP_MS) return
      last = now
      const dir = e.deltaY > 0 ? 1 : -1
      setTouring(false)
      setSelectedId(null)
      setActiveDistrict(cur => {
        const i = KC_DISTRICTS.findIndex(d => d.slug === cur)
        return KC_DISTRICTS[Math.min(KC_DISTRICTS.length - 1, Math.max(0, (i < 0 ? -1 : i) + dir))].slug
      })
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [])

  function pickDistrict(slug) {
    setTouring(false); setSelectedId(null); setActiveDistrict(slug); setPanelOpen(true)
  }
  function step(dir) {
    const i = KC_DISTRICTS.findIndex(d => d.slug === activeDistrict)
    pickDistrict(KC_DISTRICTS[(i + dir + KC_DISTRICTS.length) % KC_DISTRICTS.length].slug)
  }
  function toggleStop(id) {
    setStops(s => (s.includes(id) ? s.filter(x => x !== id) : s.length >= MAX_STOPS ? s : [...s, id]))
  }
  function toggle3D() {
    const next = !is3D
    setIs3D(next)
    mapRef.current?.easeTo({ pitch: next ? 60 : 0, duration: 800 })
  }
  function overview() {
    setTouring(false); setSelectedId(null); setActiveDistrict(null)
    mapRef.current?.flyTo({ ...KC_OVERVIEW_CAMERA, pitch: is3D ? KC_OVERVIEW_CAMERA.pitch : 0, ...FLY,
      ...(prefersReducedMotion() ? { duration: 0 } : {}) })
  }

  const district = getDistrict(activeDistrict ?? (selected ? districtFor(Number(selected.lat), Number(selected.lng)) : null))
  const topSpots = district ? grouped[district.slug].slice(0, 8) : []

  return (
    // vt-explorer + data-panel: index.css moves MapLibre's own controls clear of our overlays
    <div
      className="vt-explorer relative w-full h-full overflow-hidden"
      data-testid="city-explorer"
      data-theme={dark ? 'dark' : 'light'}
      data-panel={(district || selected || route.stops.length > 0) ? (panelOpen ? 'open' : 'collapsed') : undefined}
    >
      {/* MapLibre forces position:relative on its container, so the sizing lives on a wrapper */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="w-full h-full" aria-label="3D map of Kansas City" role="region" />
      </div>

      {/* Top-left controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-2">
        <button type="button" onClick={overview} className="explore-chip">
          <MapPin size={14} aria-hidden="true" /> All of KC
        </button>
        <button type="button" onClick={() => { setSelectedId(null); setTouring(t => !t); if (!activeDistrict) setActiveDistrict(KC_DISTRICTS[0].slug) }}
          className="explore-chip" aria-pressed={touring}>
          {touring ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />} {touring ? 'Pause tour' : 'Tour districts'}
        </button>
        <button type="button" onClick={toggle3D} className="explore-chip" aria-pressed={is3D}>
          <Layers size={14} aria-hidden="true" /> {is3D ? '3D' : '2D'}
        </button>
        <label className="sr-only" htmlFor="map-category">Show category</label>
        <select id="map-category" value={category} onChange={e => { setCategory(e.target.value); setSelectedId(null) }}
          className="explore-chip appearance-none pr-3 cursor-pointer" data-active={category !== 'all' || undefined}>
          {MAP_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <button type="button" onClick={() => setFiltersOpen(o => !o)} className="explore-chip"
          aria-expanded={filtersOpen} aria-controls="map-filters" data-active={activeFilterCount > 0 || undefined}>
          <SlidersHorizontal size={14} aria-hidden="true" /> Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        <button type="button" onClick={() => setDark(d => !d)} className="explore-chip" aria-pressed={dark}
          aria-label="Dark map" title={dark ? 'Switch to light map' : 'Switch to dark map'}>
          {dark ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />} {dark ? 'Dark' : 'Light'}
        </button>
      </div>

      {filtersOpen && (
        <div id="map-filters" role="group" aria-label="Map filters"
          className="absolute top-14 left-3 z-20 w-[min(20rem,calc(100%-1.5rem))] rounded-card bg-white/95 backdrop-blur border border-blue-brand/15 shadow-lg p-4 text-navy">
          <div className="text-sm font-semibold mb-2">Price</div>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {PRICE_LEVELS.map(p => (
              <button key={p.value} type="button" aria-pressed={filters.prices.includes(p.value)} onClick={() => togglePrice(p.value)}
                className="explore-chip" data-active={filters.prices.includes(p.value) || undefined}>{p.label}</button>
            ))}
          </div>
          <div className="text-sm font-semibold mb-2">Rating</div>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {RATING_OPTIONS.map(r => (
              <button key={r.value} type="button" aria-pressed={filters.minRating === r.value} onClick={() => setFilters(f => ({ ...f, minRating: r.value }))}
                className="explore-chip" data-active={filters.minRating === r.value || undefined}>{r.label}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold mb-4 cursor-pointer">
            <input type="checkbox" checked={openNow} onChange={e => setOpenNow(e.target.checked)} className="accent-blue-brand" />
            Open now
          </label>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500" aria-live="polite">{experiences.length} place{experiences.length === 1 ? '' : 's'}</span>
            {activeFilterCount > 0 && (
              <button type="button" className="font-semibold text-blue-brand hover:underline"
                onClick={() => { setFilters(EMPTY_FILTERS); setOpenNow(false) }}>Clear filters</button>
            )}
          </div>
        </div>
      )}

      {/* Info panel: right column on desktop, bottom sheet on mobile */}
      {(district || selected || route.stops.length > 0) && (
        <aside
          // open and collapsed classes must not both be present: Tailwind's stylesheet
          // order, not class order, decides which max-h/overflow wins
          className={`absolute z-20 bg-white/95 backdrop-blur shadow-xl border border-blue-brand/10
            left-2 right-2 bottom-[132px] rounded-card
            md:left-auto md:right-3 md:top-3 md:w-[360px]
            ${panelOpen
              ? 'overflow-y-auto max-h-[42vh] md:bottom-[140px] md:max-h-none'
              : 'overflow-hidden max-h-12 md:bottom-auto'}`}
          aria-label="Explorer details"
          data-collapsed={!panelOpen || undefined}
        >
          <div className="sticky top-0 bg-white/95 flex items-center justify-between px-4 py-2 border-b border-blue-brand/10">
            <span className="text-[11px] font-bold tracking-widest uppercase text-gray-400">
              {selected ? 'Spot' : district ? 'District' : 'Your route'}
            </span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setPanelOpen(o => !o)} className="text-xs text-blue-brand font-semibold px-2"
                aria-expanded={panelOpen}>
                {panelOpen ? 'Hide' : 'Show'}
              </button>
              {selected && (
                <button type="button" onClick={() => setSelectedId(null)} aria-label="Close spot" className="p-1 text-gray-400 hover:text-blue-brand">
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* inert while collapsed: the body is clipped out of view, so keep its
              buttons and links out of the tab order and away from screen readers */}
          <div className="p-4 space-y-4" inert={!panelOpen} aria-hidden={!panelOpen || undefined}>
            {selected ? (
              <section>
                {experiencePhoto(selected) && (
                  <img src={experiencePhoto(selected)} alt="" className="w-full h-32 object-cover rounded-[10px] mb-3" loading="lazy"
                    onError={e => { e.currentTarget.style.display = 'none' }} />
                )}
                <h2 className="font-display font-bold text-lg text-navy leading-tight">{selected.title}</h2>
                <div className="text-xs text-gray-500 mt-0.5">
                  {selected.category}{district ? ` · ${district.name}` : ''}
                  {selected.google_rating ? ` · ★ ${Number(selected.google_rating).toFixed(1)}` : ''}
                </div>
                {selected.vibe_summary && <p className="text-sm text-gray-600 mt-2">{selected.vibe_summary}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {topVibeTags(selected.vibe_tags, 4).map(t => (
                    <span key={t} className="text-[11px] font-semibold bg-blue-tint text-blue-brand px-2 py-0.5 rounded-pill">#{t}</span>
                  ))}
                </div>
                <div className="flex gap-2 mt-3">
                  <button type="button" onClick={() => toggleStop(selected.id)} className="btn-primary text-xs px-3 py-2 flex items-center gap-1"
                    disabled={!stops.includes(selected.id) && stops.length >= MAX_STOPS}>
                    {stops.includes(selected.id) ? <><Check size={14} aria-hidden="true" /> In your route</> : <><Plus size={14} aria-hidden="true" /> Add to route</>}
                  </button>
                  <Link to={`/experience/${selected.id}`} className="text-xs font-semibold text-blue-brand px-3 py-2 rounded-pill border border-blue-brand/20 hover:bg-blue-tint">
                    Details
                  </Link>
                </div>

                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mt-5 mb-2 flex items-center gap-1">
                  <Navigation size={12} aria-hidden="true" /> Close by
                </h3>
                {selectedNearby.length ? (
                  <ul className="space-y-1" data-testid="nearby-list">
                    {selectedNearby.map(n => (
                      <li key={n.experience.id}>
                        <button type="button" onClick={() => setSelectedId(n.experience.id)}
                          className="w-full flex items-center justify-between gap-2 text-left text-sm px-2 py-1.5 rounded-[8px] hover:bg-blue-tint">
                          <span className="truncate text-navy">{n.experience.title}</span>
                          <span className="text-[11px] text-gray-500 whitespace-nowrap">{formatLeg(n)} · {formatDistance(n.streetMi)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-gray-400">Nothing else within a short walk.</p>}
              </section>
            ) : district ? (
              <section>
                <h2 className="font-display font-bold text-lg text-navy leading-tight">{district.name}</h2>
                <p className="text-sm text-gray-600 mt-1">{district.tagline}</p>
                <div className="text-xs text-gray-400 mt-1">{grouped[district.slug].length} spots on Vtopia</div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mt-4 mb-2">Top spots</h3>
                <ul className="space-y-1" data-testid="top-spots">
                  {topSpots.map(e => (
                    <li key={e.id}>
                      <button type="button" onClick={() => { setTouring(false); setSelectedId(e.id) }}
                        className="w-full text-left px-2 py-1.5 rounded-[8px] hover:bg-blue-tint">
                        <div className="text-sm font-semibold text-navy truncate">{e.title}</div>
                        <div className="text-[11px] text-gray-500 truncate">
                          {e.category}{e.google_rating ? ` · ★ ${Number(e.google_rating).toFixed(1)}` : ''}
                          {topVibeTags(e.vibe_tags, 2).map(t => ` · ${vibeTagLabel(t)}`).join('')}
                        </div>
                      </button>
                    </li>
                  ))}
                  {!topSpots.length && <li className="text-xs text-gray-400">No listings mapped here yet.</li>}
                </ul>
              </section>
            ) : null}

            {route.stops.length > 0 && (
              <section className="border-t border-blue-brand/10 pt-4" data-testid="route-panel">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2 flex items-center gap-1">
                  <Route size={12} aria-hidden="true" /> Your route · {route.stops.length} stop{route.stops.length === 1 ? '' : 's'}
                </h3>
                <ol className="space-y-1.5">
                  {route.stops.map((s, i) => (
                    <li key={s.id} className="text-sm">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-gold-brand text-[11px] font-bold text-navy flex items-center justify-center flex-shrink-0">{i + 1}</span>
                        <button type="button" onClick={() => setSelectedId(s.id)} className="truncate text-left text-navy hover:text-blue-brand">{s.title}</button>
                        <button type="button" onClick={() => toggleStop(s.id)} aria-label={`Remove ${s.title}`} className="ml-auto text-gray-300 hover:text-red-500"><X size={14} /></button>
                      </div>
                      {route.legs[i] && <div className="ml-7 text-[11px] text-gray-400">↓ {formatLeg(route.legs[i])}</div>}
                    </li>
                  ))}
                </ol>
                {route.legs.length > 0 && (
                  <>
                    <div className="text-xs text-gray-600 mt-3">
                      About <b>{route.totalMinutes} min</b> of travel · {formatDistance(route.totalStreetMi)} · ordered for the shortest trip
                    </div>
                    <div className="flex gap-2 mt-2">
                      <a href={googleMapsDirectionsUrl(route.stops, { mode: routeMode })} target="_blank" rel="noopener noreferrer"
                        className="btn-primary text-xs px-3 py-2 flex items-center gap-1">
                        <ExternalLink size={13} aria-hidden="true" /> Directions in Google Maps
                      </a>
                      <button type="button" onClick={() => setStops([])} className="text-xs font-semibold text-gray-500 px-3 py-2 hover:text-red-500">Clear</button>
                    </div>
                  </>
                )}
                {route.legs.length === 0 && <p className="text-xs text-gray-400 mt-2">Add another spot to plan the order.</p>}
              </section>
            )}
          </div>
        </aside>
      )}

      {/* District carousel — swipe/scroll to fly between districts */}
      <div className={`absolute z-10 left-0 right-0 bottom-0 md:right-[376px] pb-3 pt-6 bg-gradient-to-t to-transparent ${dark ? 'from-[#0A1530]/90' : 'from-white/90'}`}>
        <div className="flex items-center gap-1 px-2">
          <button type="button" onClick={() => step(-1)} aria-label="Previous district" className="hidden md:flex explore-round"><ChevronLeft size={18} /></button>
          <div
            ref={carouselRef}
            onScroll={onCarouselScroll}
            className="relative flex-1 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none"
            role="listbox"
            aria-label="Kansas City districts"
          >
            {/* end spacers let the first and last cards reach the exact centre */}
            <div aria-hidden="true" className="flex-shrink-0 w-[calc(50%-112px)]" />
            {KC_DISTRICTS.map(d => {
              const active = d.slug === (district?.slug ?? null)
              return (
                <button
                  key={d.slug}
                  type="button"
                  data-slug={d.slug}
                  role="option"
                  aria-selected={active}
                  onClick={() => pickDistrict(d.slug)}
                  className={`snap-center flex-shrink-0 w-[200px] text-left rounded-card px-4 py-3 border transition-all ${
                    active ? 'bg-blue-brand text-white border-blue-brand shadow-lg scale-[1.03]' : 'bg-white text-navy border-blue-brand/15 hover:border-blue-brand'
                  }`}
                >
                  <div className="text-sm font-bold leading-tight">{d.name}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-white/80' : 'text-gray-400'}`}>{grouped[d.slug].length} spots</div>
                </button>
              )
            })}
            <div aria-hidden="true" className="flex-shrink-0 w-[calc(50%-112px)]" />
          </div>
          <button type="button" onClick={() => step(1)} aria-label="Next district" className="hidden md:flex explore-round"><ChevronRight size={18} /></button>
        </div>
      </div>
    </div>
  )
}
