import { normalizeVibeTags, vibeTagHashtag, vibeTagLabel } from '../../lib/vibeTags'

/**
 * #hashtag chips for an experience's vibe tags (stored most-defining first).
 * `max` limits how many show; the rest collapse into "+N" (unless showOverflow is false).
 * With `onToggle`, chips become filter buttons (`selected` = active slugs).
 */
export default function VibeTagChips({ tags, max = Infinity, size = 'sm', onToggle, selected = [], className = '', showOverflow = true }) {
  const all = normalizeVibeTags(tags)
  if (!all.length) return null
  const shown = all.slice(0, max)
  const overflow = showOverflow ? all.length - shown.length : 0
  const pad = size === 'md' ? 'text-xs px-2.5 py-1' : 'text-[11px] px-2 py-0.5'

  return (
    <div className={`flex flex-wrap gap-1 ${className}`}>
      {shown.map(slug => {
        const active = selected.includes(slug)
        const cls = `${pad} font-semibold rounded-pill leading-tight border transition-colors ${
          active
            ? 'bg-blue-brand text-white border-blue-brand'
            : 'text-blue-brand bg-blue-tint border-blue-brand/15'
        }`
        return onToggle ? (
          <button
            key={slug}
            type="button"
            aria-pressed={active}
            title={vibeTagLabel(slug)}
            onClick={() => onToggle(slug)}
            className={`${cls} hover:border-blue-brand/40`}
          >
            {vibeTagHashtag(slug)}
          </button>
        ) : (
          <span key={slug} title={vibeTagLabel(slug)} className={cls}>{vibeTagHashtag(slug)}</span>
        )
      })}
      {overflow > 0 && (
        <span className={`${pad} font-medium text-gray-400 bg-gray-50 border border-gray-100 rounded-pill leading-tight`}>
          +{overflow}
        </span>
      )}
    </div>
  )
}
