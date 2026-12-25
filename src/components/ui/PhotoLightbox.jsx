import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

/**
 * Full-screen photo viewer. Arrow keys / swipe / buttons move between photos,
 * Esc, the X or a click on the dark backdrop closes it. Photos that fail to
 * load drop out (Google photos can 404 via place-photo); if none are left it
 * closes. Focus moves to the close button and back to the opener afterwards.
 */
export default function PhotoLightbox({ urls, startIndex = 0, alt = '', onClose }) {
  const [failed, setFailed] = useState(() => new Set())
  const photos = urls.filter(u => !failed.has(u))
  const [index, setIndex] = useState(() => Math.min(Math.max(0, startIndex), Math.max(0, urls.length - 1)))
  const closeRef = useRef(null)
  const touchX = useRef(null)
  const count = photos.length
  const current = Math.min(index, Math.max(0, count - 1))

  const step = dir => setIndex(i => (count ? (Math.min(i, count - 1) + dir + count) % count : 0))

  // keyboard + scroll lock + focus handling
  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (urls.length && count === 0) onClose()
  }, [count, urls.length, onClose])

  if (!count) return null

  const stop = e => { e.stopPropagation(); e.preventDefault() }
  const url = photos[current]

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt ? `Photos of ${alt}` : 'Photos'}
      className="fixed inset-0 z-[1000] bg-black/90 flex items-center justify-center"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      onTouchStart={e => { touchX.current = e.touches[0].clientX }}
      onTouchEnd={e => {
        if (touchX.current === null) return
        const dx = e.changedTouches[0].clientX - touchX.current
        touchX.current = null
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1)
      }}
      data-testid="photo-lightbox"
    >
      <img
        key={url}
        src={url}
        alt={count > 1 ? `${alt} — photo ${current + 1} of ${count}` : alt}
        className="max-w-[94vw] max-h-[86vh] object-contain rounded-lg shadow-2xl select-none"
        draggable="false"
        onError={() => setFailed(f => new Set(f).add(url))}
      />

      <button
        ref={closeRef}
        type="button"
        aria-label="Close photos"
        onClick={e => { stop(e); onClose() }}
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
      >
        <X size={22} />
      </button>

      {count > 1 && (
        <>
          <button
            type="button" aria-label="Previous photo" onClick={e => { stop(e); step(-1) }}
            className="absolute left-3 md:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button" aria-label="Next photo" onClick={e => { stop(e); step(1) }}
            className="absolute right-3 md:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
          >
            <ChevronRight size={26} />
          </button>
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 text-white/90 text-sm font-medium bg-black/40 px-3 py-1 rounded-full" aria-live="polite">
            {current + 1} / {count}
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}
