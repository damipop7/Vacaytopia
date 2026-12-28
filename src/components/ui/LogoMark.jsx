/**
 * Vtopia logo marks (design D4a, chosen 2026-12-27).
 *
 * RouteMark  — the plain dotted-v trip route: start stop, bottom stop, gold destination.
 *              Use at 48 px and below (all UI sizes); the pictures blur when small.
 * CompassMark — D4a, the full mark: compass at the first stop, suitcase at the bottom (replaced the KC skyline 2026-12-28),
 *              palm at the gold destination. Use above 48 px (social, hero, print).
 *
 * Both are decorative here (aria-hidden): the wrapper that shows them carries the
 * accessible name "Vtopia".
 */
import { BRAND_BLUE, BRAND_GOLD } from '../../lib/brand'

/** tone: 'onLight' (blue dots) | 'onDark' (white dots). The gold end is a ring, so it works on any background. */
export function RouteMark({ tone = 'onLight', size = 32, className = '', style }) {
  const dot = tone === 'onDark' ? '#FFFFFF' : BRAND_BLUE
  return (
    <svg width={size} height={Math.round(size * (80 / 92))} viewBox="6 16 92 80" className={className} style={style}
      aria-hidden="true" focusable="false" data-testid="route-mark">
      {[[25.5, 45.7], [33, 58], [40.5, 70.3], [59, 71.1], [66, 59.7], [72.9, 48.3]].map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r="4" fill={dot} />
      ))}
      <circle cx="16" cy="30" r="8" fill={dot} />
      <circle cx="50" cy="86" r="8" fill={dot} />
      <circle cx="84" cy="30" r="8.25" fill="none" stroke={BRAND_GOLD} strokeWidth="7.5" />
    </svg>
  )
}

/** tone: 'onLight' (blue stops, white cut-outs) | 'onDark' (white stops, cut-outs in `bg`). */
export function CompassMark({ tone = 'onLight', bg = BRAND_BLUE, size = 96, className = '' }) {
  const stop = tone === 'onDark' ? '#FFFFFF' : BRAND_BLUE
  const cut = tone === 'onDark' ? bg : '#FFFFFF'
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false" data-testid="compass-mark">
      {[[32.3, 46.2], [37.7, 55.8], [62.3, 55.8], [67.7, 46.2]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="3.5" fill={stop} />)}
      <circle cx="20" cy="24" r="18" fill={stop} />
      <circle cx="50" cy="78" r="18" fill={stop} />
      <circle cx="80" cy="24" r="18" fill={BRAND_GOLD} />
      {[[20, 10.4], [33.6, 24], [20, 37.6], [6.4, 24]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.4" fill={cut} />)}
      <g transform="rotate(45 20 24)">
        <path d="M20 10.5 L25.2 24 H14.8 Z" fill={BRAND_GOLD} />
        <path d="M20 37.5 L25.2 24 H14.8 Z" fill={cut} />
      </g>
      <circle cx="20" cy="24" r="1.9" fill={stop} />
      <g transform="translate(30 54)">{/* suitcase at the bottom stop */}
        <path d="M16 19 V16 Q16 14 18 14 H22 Q24 14 24 16 V19" fill="none" stroke={cut} strokeWidth="2.4" />
        <rect x="9.5" y="18.5" width="21" height="14.5" rx="2.6" fill={BRAND_GOLD} />
        <path d="M14.7 18.5 V33 M25.3 18.5 V33" stroke={cut} strokeWidth="2.2" />
      </g>
      <g transform="translate(49.4 5) scale(.6)">
        <path d="M47 47 Q48 36 52 26 M52 26 Q43 16 35 28 M52 26 Q47 13 38 13 M52 26 Q56 12 64 14 M52 26 Q60 17 66 29" fill="none" stroke={BRAND_BLUE} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M37 50 Q50 40 63 50 Z" fill={BRAND_BLUE} />
      </g>
    </svg>
  )
}
