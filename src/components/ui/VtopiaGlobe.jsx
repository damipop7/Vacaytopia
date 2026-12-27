import { useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { prefetchExplore } from '../../hooks/useExploreExperiences'
import { startHandoff } from '../../lib/handoff'
// Self-hosted (was unpkg.com: a third-party outage blanked the globe, and its CORS failed on localhost).
// three-globe's example texture as 2048×1024 WebP (195 KB; was a 697 KB 4096×2048 JPEG) —
// sharper than the globe is ever drawn on screen.
import earthTexture from '../../assets/earth-blue-marble.webp'

const GlobeLazy = lazy(() => import('react-globe.gl'))

// Vtopia serves Kansas City only. Clicking the KC pin dives the globe in and
// hands off to the 3D city explorer at /explore.
const CITIES = [
  {
    id: 'kansas-city',
    name: 'Kansas City',
    emoji: '🥩',
    lat: 39.0997,
    lng: -94.5786,
    color: '#ef4444',
    tag: 'BBQ Capital',
    experiences: 1300,
    description: 'World-famous BBQ, jazz history, and a thriving arts scene.',
  },
]

// No inter-city arcs with a single city
const ARCS = []

// How long the fly-to animation takes (ms) — keep in sync with pointOfView call below
const FLY_DURATION = 1200
// Dive toward the city after the fly-to, then open the 3D explorer
export const DIVE_DURATION = 900
// The circular reveal starts this long before navigating, so it covers the route change
export const REVEAL_LEAD = 650
export const EXPLORE_PATH = '/explore'

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function VtopiaGlobe({ onCitySelect, onCameraAltitudeChange, immersion = 0 }) {
  const globeRef      = useRef()
  const containerRef  = useRef()
  const navigate      = useNavigate()
  const queryClient   = useQueryClient()
  const exploreTimer  = useRef(null)
  const revealTimer   = useRef(null)
  const prefetched    = useRef(false)
  const prefetch = useCallback(() => {
    if (prefetched.current) return
    prefetched.current = true
    prefetchExplore(queryClient)
  }, [queryClient])
  const altitudeCbRef = useRef(onCameraAltitudeChange)
  // Tracks the auto-dismiss timer so we can cancel it if user clicks another city
  const dismissTimer  = useRef(null)

  useEffect(() => {
    altitudeCbRef.current = onCameraAltitudeChange
  }, [onCameraAltitudeChange])

  const [size,    setSize]    = useState({ w: 600, h: 600 })
  const [active,  setActive]  = useState(null)   // city id currently shown in card
  const [hovered, setHovered] = useState(null)
  const [ready,   setReady]   = useState(false)
  // Controls the CSS opacity so we can fade-out before unmounting
  const [cardVisible, setCardVisible] = useState(false)

  // Responsive resize
  useEffect(() => {
    const update = () => {
      if (!containerRef.current) return
      const w = containerRef.current.offsetWidth
      const base = Math.min(w, 680)
      const boost = immersion * 220
      setSize({ w, h: Math.min(base + boost, Math.min(920, Math.max(base, w * 0.95))) })
    }
    update()
    const ro = new ResizeObserver(update)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [immersion])

  // ── Dismiss helpers ────────────────────────────────────────────────
  const dismissCard = useCallback(() => {
    // Fade out first, then remove from DOM after transition
    setCardVisible(false)
    setTimeout(() => setActive(null), 280)
  }, [])

  // Clean up timer on unmount
  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current)
    if (exploreTimer.current) clearTimeout(exploreTimer.current)
    if (revealTimer.current) clearTimeout(revealTimer.current)
  }, [])

  // ── Globe ready ────────────────────────────────────────────────────
  const handleGlobeReady = useCallback(() => {
    setReady(true)
    if (!globeRef.current) return

    globeRef.current.pointOfView({ lat: 35, lng: -95, altitude: 2.2 }, 0)

    const ctrl = globeRef.current.controls()
    ctrl.autoRotate      = true
    ctrl.autoRotateSpeed = 0.35
    ctrl.enableZoom      = true
    ctrl.zoomSpeed       = 0.65
    ctrl.enableRotate    = true
    ctrl.rotateSpeed     = 0.48

    const emitAltitude = () => {
      const pov = globeRef.current?.pointOfView?.()
      if (pov && typeof pov.altitude === 'number') {
        altitudeCbRef.current?.(pov.altitude)
      }
    }
    emitAltitude()
    ctrl.addEventListener('change', emitAltitude)
  }, [])

  // ── City click ────────────────────────────────────────────────────
  const handleCityClick = useCallback((point) => {
    const city = CITIES.find(c => c.id === point.id)
    if (!city) return

    // Cancel any pending auto-dismiss from a previous click
    if (dismissTimer.current) clearTimeout(dismissTimer.current)

    // Swap card content instantly, then fade it in
    setActive(city.id)
    setCardVisible(false)
    // Small rAF delay so React can mount the card before we trigger the fade-in
    requestAnimationFrame(() => requestAnimationFrame(() => setCardVisible(true)))

    onCitySelect?.(city)

    // Fly to the city, dive in, then open the 3D explorer, which continues the zoom.
    // Its code and listings download during the flight.
    prefetch()
    const fast = reducedMotion()
    const total = fast ? 0 : FLY_DURATION + DIVE_DURATION
    if (globeRef.current) {
      globeRef.current.controls().autoRotate = false
      globeRef.current.pointOfView({ lat: city.lat, lng: city.lng, altitude: 1.4 }, fast ? 0 : FLY_DURATION)
      if (!fast) {
        setTimeout(() => {
          globeRef.current?.pointOfView({ lat: city.lat, lng: city.lng, altitude: 0.25 }, DIVE_DURATION)
        }, FLY_DURATION)
      }
    }
    // Circular reveal from the pin's on-screen position covers the page swap
    if (revealTimer.current) clearTimeout(revealTimer.current)
    revealTimer.current = setTimeout(() => {
      const pt = globeRef.current?.getScreenCoords?.(city.lat, city.lng)
      const box = containerRef.current?.getBoundingClientRect()
      startHandoff({ x: pt && box ? box.left + pt.x : undefined, y: pt && box ? box.top + pt.y : undefined, label: city.name })
    }, Math.max(0, total - REVEAL_LEAD))
    if (exploreTimer.current) clearTimeout(exploreTimer.current)
    exploreTimer.current = setTimeout(() => navigate(EXPLORE_PATH, { state: { fromGlobe: true } }), total)
  }, [onCitySelect, navigate, prefetch])

  // ── Point label (hover tooltip) ───────────────────────────────────
  const pointLabel = useCallback((point) => `
    <div style="
      background:rgba(3,70,148,0.92);
      backdrop-filter:blur(8px);
      color:#fff;
      padding:6px 12px;
      border-radius:20px;
      font-family:DM Sans,sans-serif;
      font-size:12px;
      font-weight:600;
      border:1px solid rgba(245,166,35,0.4);
      pointer-events:none;
      white-space:nowrap;
    ">
      ${point.emoji} ${point.name}
      <span style="color:#F5A623;margin-left:4px;">${point.experiences}+ exp</span>
    </div>
  `, [])

  const activeCity = CITIES.find(c => c.id === active)

  return (
    <div ref={containerRef} className="relative w-full" style={{ height: size.h }}>

      {/* Loading shimmer */}
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center">
          {/* dark like the hero (bg-blue-tint showed as a white disc) */}
          <div data-testid="globe-loading" className="w-72 h-72 sm:w-80 sm:h-80 rounded-full bg-gradient-to-br from-blue-brand/40 to-[#0D1B3E]/60 border border-white/10 animate-pulse flex items-center justify-center">
            <div className="text-white/70 font-display font-black text-lg">Loading globe…</div>
          </div>
        </div>
      )}

      {/* Globe */}
      {/* hidden until handleGlobeReady has turned it to North America — it first
          draws at 0°,0° (off Africa) and used to visibly jump */}
      <div data-testid="globe-canvas" className={`transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}>
      <Suspense fallback={null}>
        <GlobeLazy
          ref={globeRef}
          width={size.w}
          height={size.h}

          globeImageUrl={earthTexture}
          atmosphereColor="#034694"
          atmosphereAltitude={0.18}
          backgroundColor="rgba(0,0,0,0)"
          showGraticules={false}

          pointsData={CITIES}
          pointLat="lat"
          pointLng="lng"
          pointColor={p => p.id === active ? '#F5A623' : p.id === hovered ? '#ffffff' : p.color}
          pointAltitude={p => p.id === active ? 0.07 : 0.04}
          pointRadius={p => p.id === active ? 0.65 : 0.52}
          pointLabel={pointLabel}
          onPointClick={handleCityClick}
          onPointHover={p => { setHovered(p?.id || null); if (p) prefetch() }}

          arcsData={ARCS}
          arcStartLat="startLat"
          arcStartLng="startLng"
          arcEndLat="endLat"
          arcEndLng="endLng"
          arcColor="color"
          arcAltitude={0.25}
          arcStroke={0.4}
          arcDashLength={0.4}
          arcDashGap={0.15}
          arcDashAnimateTime={2500}
          arcOpacity={0.5}

          ringsData={CITIES}
          ringLat="lat"
          ringLng="lng"
          ringColor={() => (t) => `rgba(245,166,35,${1 - t})`}
          ringMaxRadius={3}
          ringPropagationSpeed={1.5}
          ringRepeatPeriod={1800}

          onGlobeReady={handleGlobeReady}
          animateIn={true}
        />
      </Suspense>
      </div>

      {/* City info card */}
      {activeCity && (
        <div
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 w-72"
          style={{
            transition: 'opacity 0.28s ease, transform 0.28s ease',
            opacity: cardVisible ? 1 : 0,
            transform: `translateX(-50%) translateY(${cardVisible ? 0 : 10}px)`,
            pointerEvents: cardVisible ? 'auto' : 'none',
          }}
        >
          <div className="bg-white/95 backdrop-blur rounded-[14px] border border-blue-brand/15 p-4 shadow-xl">
            {/* Header row */}
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{activeCity.emoji}</span>
                <div>
                  <div className="font-display font-bold text-base text-[#0D1B3E] leading-tight">
                    {activeCity.name}
                  </div>
                  <div className="text-xs text-gray-400">{activeCity.experiences}+ experiences</div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-[10px] font-bold bg-gold-tint text-[#854F0B] border border-gold-brand/25 px-2 py-0.5 rounded-full">
                  {activeCity.tag}
                </span>
                {/* Close button */}
                <button
                  onClick={dismissCard}
                  className="w-5 h-5 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors text-xs leading-none"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            <p className="text-xs text-gray-500 mb-3 leading-relaxed">{activeCity.description}</p>

            <Link
              to={EXPLORE_PATH}
              state={{ fromGlobe: true }}
              className="block w-full text-center py-2 bg-gold-brand hover:bg-gold-dark text-white text-sm font-bold rounded-pill transition-colors"
            >
              Opening {activeCity.name} in 3D…
            </Link>
          </div>
        </div>
      )}

      {/* Drag/click hint */}
      {!active && ready && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center pointer-events-none max-w-[90vw]">
          <span className="text-xs text-blue-brand/60 font-medium bg-white/60 backdrop-blur px-3 py-1.5 rounded-full inline-block leading-snug">
            Drag to rotate · Click Kansas City to explore it in 3D
          </span>
        </div>
      )}
    </div>
  )
}
