import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import PhotoLightbox from '../ui/PhotoLightbox'

/**
 * Swipeable photo strip for a card. Only the first photo loads up front; the
 * rest load once the visitor starts interacting (hover, touch, focus, swipe),
 * one ahead of where they are — each extra Google photo is a paid lookup.
 * Photos that fail to load drop out; if none load, `fallback` is shown.
 * The enlarge button opens the photos full-screen without opening the listing
 * (the rest of the card is a link to the listing).
 */
export default function PhotoCarousel({ urls, fallback, alt, className = '' }) {
  const [failed, setFailed] = useState(() => new Set())
  const [index, setIndex] = useState(0)
  const [reach, setReach] = useState(0) // highest slide allowed to load
  const [enlarged, setEnlarged] = useState(false)
  const stripRef = useRef(null)

  const slides = urls.filter(u => !failed.has(u))
  const shown = slides.length ? slides : fallback ? [fallback] : []
  const multi = shown.length > 1

  const arm = () => setReach(r => Math.max(r, Math.min(1, shown.length - 1)))
  const onScroll = () => {
    const box = stripRef.current
    if (!box) return
    const i = Math.round(box.scrollLeft / box.clientWidth)
    setIndex(i)
    setReach(r => Math.max(r, i + 1))
  }
  const go = (e, dir) => {
    e.stopPropagation()
    e.preventDefault()
    const box = stripRef.current
    if (!box) return
    const i = Math.max(0, Math.min(shown.length - 1, index + dir))
    setReach(r => Math.max(r, i + 1))
    box.scrollTo({ left: i * box.clientWidth, behavior: 'smooth' })
  }
  const drop = url => setFailed(f => new Set(f).add(url))

  if (!shown.length) return null

  return (
    <div
      className={`absolute inset-0 ${className}`}
      onPointerEnter={arm}
      onTouchStart={arm}
      onFocus={arm}
      data-testid="photo-carousel"
    >
      <div
        ref={stripRef}
        onScroll={onScroll}
        className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory scrollbar-none"
      >
        {shown.map((url, i) => (
          <div key={url} className="relative w-full h-full flex-shrink-0 snap-center">
            {i <= reach && (
              <img
                src={url}
                alt={i === 0 ? alt : `${alt} — photo ${i + 1}`}
                width={400}
                height={300}
                loading={i === 0 ? 'lazy' : 'eager'}
                decoding="async"
                draggable="false"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                onError={() => drop(url)}
              />
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        aria-label={`Enlarge photos of ${alt}`}
        onClick={e => { e.stopPropagation(); e.preventDefault(); setEnlarged(true) }}
        className="absolute bottom-2 right-2 z-10 w-7 h-7 rounded-full bg-black/45 text-white flex items-center justify-center shadow md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
      >
        <Maximize2 size={14} />
      </button>

      {enlarged && (
        <PhotoLightbox urls={shown} startIndex={index} alt={alt} onClose={() => setEnlarged(false)} />
      )}

      {multi && (
        <>
          <button
            type="button" aria-label="Previous photo" onClick={e => go(e, -1)}
            className={`absolute left-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/85 text-[#0D1B3E] items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-opacity hidden md:flex ${index === 0 ? 'invisible' : ''}`}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button" aria-label="Next photo" onClick={e => go(e, 1)}
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/85 text-[#0D1B3E] items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-opacity hidden md:flex ${index === shown.length - 1 ? 'invisible' : ''}`}
          >
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex gap-1 pointer-events-none" aria-hidden="true">
            {shown.map((url, i) => (
              <span key={url} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-3.5 bg-white' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
