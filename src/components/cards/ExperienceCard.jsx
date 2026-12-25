import { Link } from 'react-router-dom'
import { useWishlist } from '../../hooks/useWishlist'
import { Heart, MapPin, Clock, Star, ExternalLink, Navigation } from 'lucide-react'
import { formatDistance, walkMinutes } from '../../lib/geo'
import { isOpenNow } from '../../lib/openingHours'
import VibeTagChips from '../ui/VibeTagChips'
import { experienceGallery } from '../../lib/photos'
import { displayRating } from '../../lib/rating'
import { priceInfo, TIER_LABELS } from '../../lib/price'
import PhotoCarousel from './PhotoCarousel'
import { resolveCta, resolveCtaLabel, hasExternalCta } from '../../lib/experienceCta'

const GRADIENTS = {
  'ci-mia': 'from-[#b2e8f8] to-[#7dd8f5]',
  'ci-nyc': 'from-[#c7d9f5] to-[#a8c4ef]',
  'ci-orl': 'from-[#fde8b4] to-[#fbd580]',
  'ci-lv':  'from-[#ddd2f8] to-[#c4b0f3]',
  'ci-no':  'from-[#b5e8d4] to-[#82d9b8]',
  'ci-grn': 'from-[#c8f0d4] to-[#9de3b4]',
}

const CATEGORY_STYLES = {
  'Food & Drink':  'bg-[#fde8b4] text-[#854F0B]',
  'Outdoors':      'bg-[#c8f0d4] text-[#27500A]',
  'Nightlife':     'bg-[#e8e0fb] text-[#3C3489]',
  'Sports':        'bg-[#fde8b4] text-[#854F0B]',
  'Arts & Culture':'bg-[#fce4ef] text-[#72243E]',
  'Wellness':      'bg-[#b5e8d4] text-[#085041]',
}

// Category stock photos used when a listing has no real image (KC only)
const PHOTOS = {
  'Kansas City': {
    'Food & Drink':  'photo-1504674900247-0877df9cc836',
    'Outdoors':      'photo-1507525428034-b723cf961d3e',
    'Nightlife':     'photo-1470229722913-7c0e2dbbafd3',
    'Sports':        'photo-1571019613454-1cb2f99b2d8b',
    'Arts & Culture':'photo-1513364776144-60967b0f800f',
    'Wellness':      'photo-1540555700478-4be289fbecef',
  },
}

const FALLBACK_PHOTOS = {
  'Food & Drink':  'photo-1414235077428-338989a2e8c0',
  'Outdoors':      'photo-1441974231531-c6227db76b6e',
  'Nightlife':     'photo-1516450360452-9312f5e86fc7',
  'Sports':        'photo-1571019613454-1cb2f99b2d8b',
  'Arts & Culture':'photo-1578662996442-48f60103fc96',
  'Wellness':      'photo-1540555700478-4be289fbecef',
}

function getPhotoUrl(category, city) {
  const photoId =
    PHOTOS[city]?.[category] ||
    FALLBACK_PHOTOS[category] ||
    'photo-1476514525535-07fb3b4ae5f1'
  return `https://images.unsplash.com/${photoId}?w=400&h=300&fit=crop&auto=format&q=80`
}

function getCategoryFallbackUrl(category) {
  const photoId = FALLBACK_PHOTOS[category] || 'photo-1476514525535-07fb3b4ae5f1'
  return `https://images.unsplash.com/${photoId}?w=400&h=300&fit=crop&auto=format&q=80`
}

const GENERIC_PLAIN_TAGS = new Set([
  'food', 'drink', 'food & drink', 'outdoors', 'outdoor', 'nightlife',
  'sports', 'sport', 'arts', 'arts & culture', 'wellness', 'culture',
  'kansas city', 'kc', 'restaurant', 'bar', 'cafe', 'park',
  'free', 'paid', 'indoor', 'attraction',
])

// OSM leisure values that are too generic to surface
const SUPPRESS_LEISURE = new Set(['park', 'garden', 'pitch', 'common', 'playground'])
// OSM tourism values to suppress (attraction is too vague; museum/gallery are fine)
const SUPPRESS_TOURISM = new Set(['attraction', 'yes', 'information'])

function toTitleCase(str) {
  return str
    .split(/[\s_]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

function joinParts(raw) {
  // semicolon-delimited multi-values → "Part1 & Part2" (max 2 parts)
  return raw.split(';').slice(0, 2).map(p => toTitleCase(p.trim())).join(' & ')
}

// Returns a human label for a single raw tag, or null to suppress it.
// eslint-disable-next-line react-refresh/only-export-components
export function formatTag(raw) {
  if (!raw || typeof raw !== 'string') return null
  const tag = raw.trim()
  const colonIdx = tag.indexOf(':')

  if (colonIdx === -1) {
    // plain tag — suppress if generic or too short
    const lower = tag.toLowerCase()
    if (GENERIC_PLAIN_TAGS.has(lower) || lower.length < 4) return null
    return toTitleCase(tag)
  }

  const key   = tag.slice(0, colonIdx).toLowerCase()
  const value = tag.slice(colonIdx + 1)

  switch (key) {
    case 'cuisine': return joinParts(value)
    case 'sport':   return joinParts(value)
    case 'leisure': {
      const lower = value.toLowerCase().replace(/_/g, ' ')
      if (SUPPRESS_LEISURE.has(lower)) return null
      // human-friendly overrides for common leisure values
      const LEISURE_MAP = {
        'sports centre': 'Sports & Fitness',
        'disc golf course': 'Disc Golf',
        'golf course': 'Golf',
        'amusement arcade': 'Arcade',
        'sports hall': 'Sports & Fitness',
        'fitness centre': 'Fitness',
        'swimming pool': 'Swimming',
        'ice rink': 'Ice Skating',
        'bowling alley': 'Bowling',
      }
      return LEISURE_MAP[lower] ?? toTitleCase(value)
    }
    case 'tourism': {
      const lower = value.toLowerCase()
      if (SUPPRESS_TOURISM.has(lower)) return null
      return toTitleCase(value)
    }
    case 'amenity': {
      // surface only specific useful amenity values
      const AMENITY_ALLOW = {
        'theatre': 'Theatre',
        'cinema': 'Cinema',
        'nightclub': 'Nightclub',
        'casino': 'Casino',
        'arts_centre': 'Arts Centre',
        'marketplace': 'Market',
      }
      return AMENITY_ALLOW[value.toLowerCase()] ?? null
    }
    default: return null
  }
}

// Priority by OSM key — higher = surfaces first
function keyPriority(raw) {
  const colonIdx = raw.indexOf(':')
  if (colonIdx === -1) return 1
  const key = raw.slice(0, colonIdx).toLowerCase()
  return { cuisine: 10, sport: 9, leisure: 6, tourism: 5, amenity: 4 }[key] ?? 1
}

// eslint-disable-next-line react-refresh/only-export-components
export function pickHighlights(tags, max = 3) {
  if (!tags?.length) return { shown: [], overflow: 0 }

  const seen   = new Set()
  const result = []

  const sorted = [...tags].sort((a, b) => keyPriority(b) - keyPriority(a))

  for (const raw of sorted) {
    const label = formatTag(raw)
    if (!label) continue
    const key = label.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push({ label, priority: keyPriority(raw) })
  }

  const shown    = result.slice(0, max).map(r => r.label)
  const overflow = Math.max(0, result.length - max)
  return { shown, overflow }
}

// eslint-disable-next-line react-refresh/only-export-components -- shared utility exported for ExperiencePage
export function getPriceTierLabel(tier) {
  return TIER_LABELS[tier] ?? ''
}

/**
 * Price badge from priceInfo(): "Free" only for genuinely free places, a menu
 * range ("$12–28") or tier ("$$") when known, and nothing at all when the
 * price isn't on file (an empty span keeps the card footer's layout).
 */
export function PriceTier({ exp, className = '' }) {
  const info = priceInfo(exp)
  if (info.kind === 'unknown') return <span className={className} data-testid="price" data-kind="unknown" />
  if (info.kind === 'free') {
    return <span className={`text-xs font-semibold text-green-600 ${className}`} title={info.title} data-testid="price" data-kind="free">Free</span>
  }
  if (info.kind === 'range') {
    return <span className={`text-xs font-semibold text-[#0D1B3E] ${className}`} title={info.title} data-testid="price" data-kind="range">{info.label}</span>
  }
  const empty = '$$$$'.slice(info.label.length)
  return (
    <span className={`text-xs font-semibold ${className}`} title={info.title} data-testid="price" data-kind="tier">
      <span className="text-[#0D1B3E]">{info.label}</span>
      {empty && <span className="text-gray-200">{empty}</span>}
    </span>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- shared display constants used across pages
export { PHOTOS, FALLBACK_PHOTOS, GRADIENTS, CATEGORY_STYLES, getPhotoUrl, getCategoryFallbackUrl }

export default function ExperienceCard({ experience, showForYou = false, distanceMi: distMi = null }) {
  const { isSaved, toggleSave, isSaving, saveError } = useWishlist()

  if (!experience) return null

  const {
    id, title, city, category,
    duration_label,
    image_gradient, is_sponsored, _score, tags, hours, vibe_tags,
  } = experience

  const openStatus = isOpenNow(hours) // null = no data, true = open, false = closed

  const { shown: highlights, overflow: highlightOverflow } = pickHighlights(tags)

  const saved         = isSaved(id)
  const gradient      = GRADIENTS[image_gradient] || GRADIENTS['ci-mia']
  const catStyle      = CATEGORY_STYLES[category] || 'bg-gray-100 text-gray-600'
  const isForYou      = showForYou && _score && _score >= 60
  const categoryPhoto = getPhotoUrl(category, city)
  const fallbackPhoto = getCategoryFallbackUrl(category)
  const shownRating   = displayRating(experience)
  const gallery       = experienceGallery(experience)


  return (
    // The whole card opens the listing through the title's link, stretched over the card
    // (after:inset-0), so it works with a keyboard, a screen reader and middle-click.
    // The heart and the booking link sit above it (z-10).
    <div className="card relative overflow-hidden group">
      <div className={`relative h-44 bg-gradient-to-br ${gradient} overflow-hidden`}>
        <PhotoCarousel
          urls={gallery.length ? gallery : [categoryPhoto]}
          fallback={fallbackPhoto}
          alt={title}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />

        {is_sponsored && (
          <div className="pointer-events-none absolute top-2 left-2 bg-white/90 text-[#854F0B] text-[10px] font-bold px-2 py-0.5 rounded-full border border-gold-brand/30 z-10">
            ✦ Sponsored
          </div>
        )}

        {distMi !== null ? (
          <div className="pointer-events-none absolute bottom-2 left-2 bg-white/90 text-blue-brand text-[10px] font-bold px-2 py-0.5 rounded-full border border-blue-brand/20 z-10 flex items-center gap-1">
            <Navigation size={9} aria-hidden="true" />
            {walkMinutes(distMi) ? `${walkMinutes(distMi)} min walk` : formatDistance(distMi)}
          </div>
        ) : isForYou && !is_sponsored ? (
          <div className="pointer-events-none absolute bottom-2 left-2 bg-gold-brand text-white text-[10px] font-bold px-2 py-0.5 rounded-full z-10">
            ✨ For You
          </div>
        ) : null}

        <button
          className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all z-10
            ${saved
              ? 'bg-red-50 border border-red-200 text-red-500'
              : 'bg-white/90 border border-blue-brand/15 text-gray-400 hover:text-red-400'
            }
            ${isSaving ? 'opacity-60' : 'hover:scale-110'}
          `}
          onClick={(e) => { e.stopPropagation(); toggleSave(id) }}
          disabled={isSaving}
          aria-label={saved ? 'Remove from saved' : 'Save experience'}
        >
          <Heart
            size={15}
            aria-hidden="true"
            fill={saved ? 'currentColor' : 'none'}
          />
        </button>
        {saveError && (
          <div role="alert" className="absolute top-11 right-2 z-10 max-w-[70%] bg-white/95 text-red-600 text-[11px] font-medium px-2 py-1 rounded-[9px] border border-red-200 shadow-sm">
            {saveError}
          </div>
        )}
      </div>

      <div className="p-4">
        <span className={`tag-category ${catStyle} mb-2`}>{category}</span>

        <h3 className="font-display font-bold text-base text-[#0D1B3E] mb-1 leading-snug line-clamp-2 group-hover:text-blue-brand transition-colors">
          <Link
            to={`/experience/${id}`}
            className="after:absolute after:inset-0 after:content-[''] focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-blue-brand focus-visible:after:rounded-card"
          >
            {title}
          </Link>
        </h3>

        <div className="text-xs text-gray-400 mb-3 flex items-center gap-1.5 flex-wrap">
          <span className="flex items-center gap-0.5"><MapPin size={11} aria-hidden="true" />{city}</span>
          {duration_label && <><span>·</span><span className="flex items-center gap-0.5"><Clock size={11} aria-hidden="true" />{duration_label}</span></>}
          {shownRating && (
            <><span>·</span>
            <span className="flex items-center gap-0.5" data-testid="card-rating">
              <Star size={11} aria-hidden="true" fill="currentColor" className="text-gold-brand" />
              <span className="text-gold-brand font-semibold">{shownRating.value.toFixed(1)}</span>
              {shownRating.count > 0 && <span>({shownRating.count.toLocaleString()}{shownRating.source === 'google' ? ' Google' : ''})</span>}
            </span></>
          )}
          {openStatus !== null && (
            <><span>·</span>
            <span className={`flex items-center gap-0.5 font-medium ${openStatus ? 'text-green-600' : 'text-red-400'}`}>
              <span className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${openStatus ? 'bg-green-500' : 'bg-red-400'}`} aria-hidden="true" />
              {openStatus ? 'Open' : 'Closed'}
            </span></>
          )}
        </div>

        {vibe_tags?.length > 0 ? (
          <VibeTagChips tags={vibe_tags} max={3} className="mb-3" />
        ) : highlights.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {highlights.map(h => (
              <span key={h} className="text-[11px] font-medium text-blue-brand bg-blue-tint border border-blue-brand/15 px-2 py-0.5 rounded-pill leading-tight">
                {h}
              </span>
            ))}
            {highlightOverflow > 0 && (
              <span className="text-[11px] font-medium text-gray-400 bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-pill leading-tight">
                +{highlightOverflow} more
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-blue-brand/8">
          <PriceTier exp={experience} />
          <div className="flex items-center gap-2">
            {/* Follow-through CTA — same per-type resolveCta() logic as the experience detail page,
                so walk-up/walk-in places (Starbucks, a park, a bar with no cover) never get a fake "Book" link */}
            {hasExternalCta(experience) && (() => {
              const linkVerified = !experience.link_status || experience.link_status === 'verified'
              const cta = resolveCtaLabel(resolveCta(experience), linkVerified)
              return (
                <a
                  href={cta.primary.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  aria-label={cta.primary.label.replace(' →', '')}
                  className="relative z-10 text-gray-400 hover:text-blue-brand transition-colors"
                >
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              )
            })()}
            <span aria-hidden="true" className="text-sm text-blue-brand group-hover:text-blue-600 font-medium transition-colors flex items-center gap-0.5">
              View details →
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
