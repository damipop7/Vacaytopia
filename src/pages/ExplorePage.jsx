import { lazy, Suspense, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useExploreExperiences } from '../hooks/useExploreExperiences'

// MapLibre (~800 KB) loads only on this page
const CityExplorer3D = lazy(() => import('../components/explore/CityExplorer3D'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export default function ExplorePage() {
  const [webgl] = useState(hasWebGL)
  const fromGlobe = !!useLocation().state?.fromGlobe
  const { data: experiences = [], isLoading, error } = useExploreExperiences()

  return (
    <>
      <Helmet>
        <title>Explore Kansas City in 3D | Vtopia</title>
        <meta name="description" content="Fly through Kansas City's districts in 3D, see what's close to what, and plan a walking route between spots." />
        <link rel="canonical" href="https://www.vtopia.world/explore" />
      </Helmet>
      <div className="h-[calc(100dvh-64px-64px)] md:h-[calc(100dvh-64px)]" style={{ background: 'var(--bg)' }}>
        <h1 className="sr-only">Explore Kansas City in 3D</h1>
        {!webgl ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="font-display font-bold text-xl text-[#0D1B3E] mb-2">3D maps aren’t supported on this device</div>
            <p className="text-gray-500 text-sm mb-5">Your browser doesn’t support WebGL. The regular map shows every spot.</p>
            <Link to="/browse" className="btn-primary text-sm">Open the map on Browse</Link>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center text-sm text-red-600 px-6 text-center">
            Couldn’t load Kansas City spots. Check your connection and try again.
          </div>
        ) : (
          <Suspense fallback={<div className="h-full flex items-center justify-center text-sm text-gray-400 animate-pulse">Loading 3D Kansas City…</div>}>
            {isLoading
              ? <div className="h-full flex items-center justify-center text-sm text-gray-400 animate-pulse">Loading Kansas City spots…</div>
              : <CityExplorer3D experiences={experiences} introFromGlobe={fromGlobe} />}
          </Suspense>
        )}
      </div>
    </>
  )
}
