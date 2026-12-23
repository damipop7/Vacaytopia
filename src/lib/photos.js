/**
 * Photos for a listing.
 *
 * Google photos expire, so they are always served through the place-photo edge
 * function (?id=…&n=…), which redirects to a fresh link or 404s (the gallery
 * then drops that slide). The business website's own share image
 * (site_image_url) and our own/stock images are used as stored.
 */
const PLACE_PHOTO_FN = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/place-photo`
const GOOGLE_HOSTED = /^([a-z0-9-]+\.)*googleusercontent\.com\//i
export const GALLERY_MAX = 5
const UNKNOWN_GOOGLE_COUNT = 3 // before a place's photos have been looked up

const isGoogleHosted = url => GOOGLE_HOSTED.test(url.replace(/^https?:\/\//i, ''))
export const placePhotoUrl = (id, n = 0) => `${PLACE_PHOTO_FN}?id=${encodeURIComponent(id)}&n=${n}`

/** Ordered, de-duplicated image URLs for a listing's gallery (may be empty). */
export function experienceGallery(exp, max = GALLERY_MAX) {
  if (!exp) return []
  const google = []
  if (exp.google_place_id && exp.id) {
    const known = Array.isArray(exp.google_photos)
    const count = known ? exp.google_photos.length : UNKNOWN_GOOGLE_COUNT
    for (let n = 0; n < Math.min(count, max); n++) google.push(placePhotoUrl(exp.id, n))
  }
  const site = exp.site_image_url || null
  const stored = exp.image_url && !isGoogleHosted(exp.image_url) ? exp.image_url : null
  // best Google photo first, then the venue's own image, then more Google photos
  const list = [google[0], site, ...google.slice(1), google.length || site ? null : stored]
  return [...new Set(list.filter(Boolean))].slice(0, max)
}

/** The cover photo (first gallery image), or null. */
export const experiencePhoto = exp => experienceGallery(exp, 1)[0] ?? null
