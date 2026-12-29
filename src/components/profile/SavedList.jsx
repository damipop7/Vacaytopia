import { useState } from 'react'
import ExperienceCard from '../cards/ExperienceCard'
import { sortExperiences, matchesFilters, PRICE_LEVELS } from '../../lib/experienceFilters'

const SAVED_SORTS = ['Recently saved', 'Top Rated', 'Price ↑', 'Price ↓', 'A–Z']
const CATEGORY_LABELS = { 'Arts & Culture': 'Arts' }

/** The visitor's saved experiences, with sort, category and price filters. `wishlist` arrives newest first. */
export default function SavedList({ wishlist }) {
  const [sort, setSort] = useState('Recently saved')
  const [category, setCategory] = useState('all')
  const [price, setPrice] = useState('')

  const items = wishlist.filter(Boolean)
  const categories = [...new Set(items.map(e => e.category).filter(Boolean))].sort()
  const order = new Map(items.map((e, i) => [e.id, i]))
  const shown = sortExperiences(
    items
      .filter(e => category === 'all' || e.category === category)
      .filter(e => matchesFilters(e, { prices: price ? [price] : [], minRating: 0, district: null, vibes: [] })),
    sort,
    (a, b) => order.get(a.id) - order.get(b.id), // Recently saved, and ties
  )

  const select = 'rounded-[9px] border border-blue-brand/15 bg-white text-sm text-gray-600 px-3 py-2 min-h-[40px]'
  return (
    <>
      {items.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 mb-4" data-testid="saved-toolbar">
          <label className="sr-only" htmlFor="saved-sort">Sort saved experiences</label>
          <select id="saved-sort" value={sort} onChange={e => setSort(e.target.value)} className={select}>
            {SAVED_SORTS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {categories.length > 1 && (
            <>
              <label className="sr-only" htmlFor="saved-category">Filter by category</label>
              <select id="saved-category" value={category} onChange={e => setCategory(e.target.value)} className={select}>
                <option value="all">All categories</option>
                {categories.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</option>)}
              </select>
            </>
          )}
          <label className="sr-only" htmlFor="saved-price">Filter by price</label>
          <select id="saved-price" value={price} onChange={e => setPrice(e.target.value)} className={select}>
            <option value="">Any price</option>
            {PRICE_LEVELS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <span className="text-xs text-gray-400 ml-auto">
            {shown.length === items.length ? `${items.length} saved` : `Showing ${shown.length} of ${items.length}`}
          </span>
        </div>
      )}
      {shown.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {shown.map(exp => <ExperienceCard key={exp.id} experience={exp} />)}
        </div>
      ) : (
        <div className="text-center py-10 text-sm text-gray-400">
          Nothing saved matches these filters.{' '}
          <button type="button" className="text-blue-brand font-semibold hover:underline"
            onClick={() => { setCategory('all'); setPrice('') }}>Show all</button>
        </div>
      )}
    </>
  )
}
