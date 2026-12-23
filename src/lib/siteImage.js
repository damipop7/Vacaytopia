// Pure helpers for scripts/fetchSiteImages.ts: find a business website's own
// share image (og:image / twitter:image) in its HTML.

// Platform pages, not the venue's own site: their share image is the platform's
// logo or someone else's photo.
const PLATFORM_DOMAINS = [
  'instagram.com', 'facebook.com', 'fb.com', 'tiktok.com', 'x.com', 'twitter.com',
  'linktr.ee', 'yelp.com', 'tripadvisor.com', 'google.com', 'goo.gl',
  'doordash.com', 'ubereats.com', 'grubhub.com', 'toasttab.com',
  'opentable.com', 'resy.com', 'tock.com', 'exploretock.com',
  'eventbrite.com', 'ticketmaster.com', 'axs.com',
  'viator.com', 'getyourguide.com', 'klook.com', 'booking.com', 'airbnb.com',
]

const META_KEYS = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']

// Not a photo of the place: icons, vector logos, tracking pixels.
const NOT_A_PHOTO = /\.(svg|ico)(\?|#|$)|favicon|apple-touch-icon|\/logo[^/]*\.(png|gif)(\?|#|$)/i

const hostOf = url => {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, '') } catch { return null }
}

/** True for a site whose share image belongs to a platform, not the venue. */
export function isPlatformSite(url) {
  const host = hostOf(url)
  if (!host) return true
  return PLATFORM_DOMAINS.some(d => host === d || host.endsWith(`.${d}`))
}

const decodeEntities = s => s
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))
  return m ? decodeEntities((m[2] ?? m[3] ?? m[4] ?? '').trim()) : null
}

/**
 * The page's share image as an absolute https URL, or null.
 * Looks at <meta property|name="og:image" …> and friends, in priority order,
 * resolving relative URLs against `pageUrl`.
 */
export function extractShareImage(html, pageUrl) {
  if (!html || !pageUrl) return null
  const found = {}
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, 'property') || attr(tag, 'name') || '').toLowerCase()
    const content = attr(tag, 'content')
    if (META_KEYS.includes(key) && content && !(key in found)) found[key] = content
  }
  for (const key of META_KEYS) {
    const raw = found[key]
    if (!raw) continue
    let url
    try { url = new URL(raw, pageUrl) } catch { continue }
    if (url.protocol === 'http:') url.protocol = 'https:' // the app is served over https
    if (url.protocol !== 'https:') continue
    if (NOT_A_PHOTO.test(url.pathname + url.search)) continue
    return url.href
  }
  return null
}
