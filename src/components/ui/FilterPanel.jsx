import { PRICE_LEVELS, RATING_OPTIONS, DISTRICT_OPTIONS, EMPTY_FILTERS, countActiveFilters } from '../../lib/experienceFilters'
import { vibeTagLabel } from '../../lib/vibeTags'

const heading = 'text-[10px] font-bold tracking-widest uppercase text-gray-400 mb-2'

function Chip({ on, onClick, children, big, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={`${big ? 'min-h-[44px] px-4 py-2 text-sm' : 'px-2.5 py-1 text-xs'} rounded-pill font-semibold transition-all ${
        on ? 'bg-blue-brand text-white' : 'border border-blue-brand/15 text-gray-500 hover:border-blue-brand hover:text-blue-brand'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * Sort + filters for a list of experiences. Pass only the parts a page needs:
 * omit `sortOptions` to hide sorting, `vibeChoices` (or an empty list) to hide vibes, etc.
 */
export default function FilterPanel({
  sort, onSort, sortOptions, disabledSorts = [],
  filters = EMPTY_FILTERS, onFilters, vibeChoices = [], showDistrict = true, showPrice = true, showRating = true,
  big = false, idPrefix = 'f',
}) {
  const set = patch => onFilters?.({ ...filters, ...patch })
  const toggle = (key, value) => {
    const cur = filters[key] ?? []
    set({ [key]: cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value] })
  }
  const active = countActiveFilters(filters)
  const gap = big ? 'gap-2' : 'gap-1.5'

  return (
    <div className="flex flex-col gap-5" data-testid="filter-panel">
      {sortOptions && (
        <div role="group" aria-label="Sort by">
          <div className={heading}>Sort by</div>
          <div className={`flex flex-wrap ${gap}`}>
            {sortOptions.filter(s => !disabledSorts.includes(s)).map(s => (
              <Chip key={s} big={big} on={sort === s} onClick={() => onSort(s)}>{s}</Chip>
            ))}
          </div>
        </div>
      )}

      {onFilters && showPrice && (
        <div role="group" aria-label="Price">
          <div className={heading}>Price</div>
          <div className={`flex flex-wrap ${gap}`}>
            {PRICE_LEVELS.map(p => (
              <Chip key={p.value} big={big} on={filters.prices.includes(p.value)} onClick={() => toggle('prices', p.value)}
                label={p.value === 'free' ? 'Free' : `Price ${p.label}`}>{p.label}</Chip>
            ))}
          </div>
        </div>
      )}

      {onFilters && showRating && (
        <div role="group" aria-label="Rating">
          <div className={heading}>Rating</div>
          <div className={`flex flex-wrap ${gap}`}>
            {RATING_OPTIONS.map(o => (
              <Chip key={o.value} big={big} on={filters.minRating === o.value} onClick={() => set({ minRating: o.value })}
                label={o.value ? `Rated ${o.label}` : 'Any rating'}>{o.value ? `★ ${o.label}` : o.label}</Chip>
            ))}
          </div>
        </div>
      )}

      {onFilters && showDistrict && (
        <div>
          <label htmlFor={`${idPrefix}-district`} className={heading + ' block'}>Neighborhood</label>
          <select
            id={`${idPrefix}-district`}
            value={filters.district ?? ''}
            onChange={e => set({ district: e.target.value || null })}
            className={`w-full rounded-[9px] border border-blue-brand/15 bg-white text-gray-600 ${big ? 'min-h-[44px] px-3 text-sm' : 'px-2.5 py-1.5 text-xs'}`}
          >
            <option value="">All neighborhoods</option>
            {DISTRICT_OPTIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
      )}

      {onFilters && vibeChoices.length > 0 && (
        <div role="group" aria-label="Vibe">
          <div className={heading}>Vibe</div>
          <div className={`flex flex-wrap ${gap}`}>
            {vibeChoices.map(t => (
              <Chip key={t} big={big} on={filters.vibes.includes(t)} onClick={() => toggle('vibes', t)}>{vibeTagLabel(t)}</Chip>
            ))}
          </div>
        </div>
      )}

      {onFilters && active > 0 && (
        <button type="button" onClick={() => onFilters({ ...EMPTY_FILTERS })}
          className="self-start text-xs font-semibold text-blue-brand hover:underline">
          Clear {active} filter{active > 1 ? 's' : ''}
        </button>
      )}
    </div>
  )
}
