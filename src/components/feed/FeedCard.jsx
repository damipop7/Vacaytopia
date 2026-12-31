import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, ThumbsDown, Sparkles, Share2, Navigation, Info, Footprints } from 'lucide-react'
import { MapPinCheck } from 'lucide-react'
import { topVibeTags } from '../../lib/vibeTags'
import { isOpenNow } from '../../lib/openingHours'
import { districtFor, getDistrict } from '../../lib/districts'
import { formatLeg } from '../../lib/proximity'
import { CATEGORY_COLORS, DEFAULT_COLOR } from '../../lib/exploreGeo'
import { experiencePhoto } from '../../lib/photos'
import { priceInfo } from '../../lib/price'

const CATEGORY_MARK = {
  'Food & Drink': '🍽️', 'Nightlife': '🎷', 'Outdoors': '🌳', 'Arts & Culture': '🎨', 'Sports': '🏟️', 'Wellness': '🧘',
}


/**
 * One full-screen card. Photo with a slow drift (Atmosfy-style "vibe"), the
 * reason it's in your feed, vibe tags, and a TikTok-style action rail.
 * Double-tap the photo to like.
 */
export default function FeedCard({ exp, active, liked, closeBy, onSignal, onLike, onShare, beenHere = false, onBeenHere }) {
  const [burst, setBurst] = useState(0)
  const [photoFailed, setPhotoFailed] = useState(false)
  const photo = experiencePhoto(exp)
  const showPhoto = !!photo && !photoFailed
  const tint = CATEGORY_COLORS[exp.category] ?? DEFAULT_COLOR
  const lastTap = useRef(0)
  const open = isOpenNow(exp.hours)
  const district = getDistrict(districtFor(Number(exp.lat), Number(exp.lng)))
  const rating = exp.google_rating ?? exp.rating
  const price = priceInfo(exp).label

  function onTap() {
    const now = Date.now()
    if (now - lastTap.current < 300) {
      setBurst(b => b + 1)
      if (!liked) onLike(exp)
    }
    lastTap.current = now
  }

  return (
    <article
      className="feed-card relative h-full w-full snap-start snap-always overflow-hidden bg-navy text-white"
      data-id={exp.id}
      aria-label={exp.title}
    >
      <div className="absolute inset-0" onClick={onTap}>
        {showPhoto ? (
          <img
            src={photo}
            alt=""
            className={`feed-photo absolute inset-0 w-full h-full object-cover ${active ? 'is-active' : ''}`}
            loading={active ? 'eager' : 'lazy'}
            draggable="false"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          // No photo: an "atmosphere" card in the category's colour
          <div className={`feed-atmo absolute inset-0 ${active ? 'is-active' : ''}`} style={{ '--tint': tint }} data-testid="feed-atmo">
            <span className="feed-atmo-mark" aria-hidden="true">{CATEGORY_MARK[exp.category] ?? '✦'}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/85 pointer-events-none" />
        {burst > 0 && <Heart key={burst} className="feed-heart-burst" size={110} fill="#F5A623" stroke="none" aria-hidden="true" />}
      </div>

      {/* Reason chip */}
      <div className="absolute top-4 left-4 right-20 flex flex-wrap gap-2 pointer-events-none">
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-pill backdrop-blur ${exp._feedExplore ? 'bg-gold-brand text-navy' : 'bg-white/20 text-white'}`}>
          {exp._feedExplore ? '✦ ' : ''}{exp._feedReason}
        </span>
        {open !== null && (
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-pill backdrop-blur ${open ? 'bg-emerald-500/85' : 'bg-black/40'}`}>
            {open ? 'Open now' : 'Closed now'}
          </span>
        )}
      </div>

      {/* Bottom info */}
      <div className="absolute left-0 right-16 bottom-0 p-4 pb-6 md:pb-8">
        <div className="text-xs text-white/75 font-semibold">
          {[exp.category, district?.name, price, rating ? `★ ${Number(rating).toFixed(1)}` : null].filter(Boolean).join(' · ')}
        </div>
        <h2 className="font-display font-black text-2xl md:text-3xl leading-tight mt-1 drop-shadow">{exp.title}</h2>
        {(exp.vibe_summary || exp.description) && (
          <p className="text-sm text-white/85 mt-1.5 line-clamp-2">{exp.vibe_summary || exp.description}</p>
        )}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {topVibeTags(exp.vibe_tags, 4).map(t => (
            <span key={t} className="text-[11px] font-semibold bg-white/15 backdrop-blur px-2 py-0.5 rounded-pill">#{t}</span>
          ))}
        </div>
        {closeBy && (
          <Link
            to={`/experience/${closeBy.experience.id}`}
            onClick={() => onSignal(exp, 'open')}
            className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold bg-black/35 backdrop-blur px-3 py-1.5 rounded-pill hover:bg-black/50"
          >
            <Footprints size={13} aria-hidden="true" /> {formatLeg(closeBy)} to {closeBy.experience.title}
          </Link>
        )}
      </div>

      {/* Action rail */}
      <div className="absolute right-2 bottom-6 md:bottom-8 flex flex-col items-center gap-4">
        <RailButton label={liked ? 'Liked' : 'Like'} pressed={liked} onClick={() => { setBurst(b => b + (liked ? 0 : 1)); onLike(exp) }}>
          <Heart size={24} fill={liked ? '#F5A623' : 'none'} stroke={liked ? '#F5A623' : 'currentColor'} />
        </RailButton>
        <RailButton label="More like this" onClick={() => onSignal(exp, 'more', true)}>
          <Sparkles size={22} />
        </RailButton>
        <RailButton label="Not for me" onClick={() => onSignal(exp, 'hide', true)}>
          <ThumbsDown size={22} />
        </RailButton>
        {onBeenHere && (
          <RailButton label="Been here" pressed={beenHere} onClick={() => onBeenHere(exp)}>
            <MapPinCheck size={22} stroke={beenHere ? '#F5A623' : 'currentColor'} />
          </RailButton>
        )}
        <RailButton label="Share" onClick={() => onShare(exp)}>
          <Share2 size={22} />
        </RailButton>
        {Number.isFinite(Number(exp.lat)) && exp.lat !== null && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${Number(exp.lat)},${Number(exp.lng)}`}
            target="_blank" rel="noopener noreferrer"
            onClick={() => onSignal(exp, 'open')}
            className="feed-rail-btn" aria-label="Directions"
          >
            <Navigation size={22} /><span>Go</span>
          </a>
        )}
        <Link to={`/experience/${exp.id}`} onClick={() => onSignal(exp, 'open')} className="feed-rail-btn" aria-label="Details">
          <Info size={22} /><span>Info</span>
        </Link>
      </div>
    </article>
  )
}

function RailButton({ label, pressed, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={pressed} className="feed-rail-btn">
      {children}<span>{label === 'More like this' ? 'More' : label === 'Not for me' ? 'Less' : label}</span>
    </button>
  )
}
