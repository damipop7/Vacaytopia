import { useState } from 'react'
import { ExternalLink, FileText, UtensilsCrossed } from 'lucide-react'
import { useMenu, groupMenuItems, limitMenuGroups } from '../../hooks/useMenu'
import PhotoLightbox from '../ui/PhotoLightbox'

const COLLAPSED_ITEMS = 12
const safeUrl = u => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null)
const money = n => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`)

export default function MenuSection({ experienceId, title }) {
  const { data: menu } = useMenu(experienceId)
  const [expanded, setExpanded] = useState(false)
  const [lightboxAt, setLightboxAt] = useState(null)

  if (!menu) return null
  const photos = (menu.photo_urls ?? []).map(safeUrl).filter(Boolean)
  const pdfs = (menu.pdf_urls ?? []).map(safeUrl).filter(Boolean)
  const menuUrl = safeUrl(menu.menu_url)
  const items = Array.isArray(menu.items) ? menu.items : []
  if (!photos.length && !pdfs.length && !items.length && !menuUrl) return null

  const groups = groupMenuItems(items)
  const shownGroups = limitMenuGroups(groups, expanded ? Infinity : COLLAPSED_ITEMS)
  const hidden = items.length - shownGroups.reduce((n, g) => n + g.items.length, 0)
  const asOf = menu.fetched_at ? new Date(menu.fetched_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : null
  const hasRange = menu.price_min != null && menu.price_max != null

  return (
    <div className="bg-white rounded-card border border-blue-brand/10 p-6 mb-4" data-testid="menu-section">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <h2 className="font-display font-bold text-lg text-[#0D1B3E] flex items-center gap-2">
          <UtensilsCrossed size={18} aria-hidden="true" className="text-blue-brand" /> Menu
        </h2>
        {hasRange && (
          <span className="text-sm font-semibold text-blue-brand bg-blue-tint px-3 py-1 rounded-pill" data-testid="menu-range">
            Most items {money(Number(menu.price_min))}–{money(Number(menu.price_max))}
          </span>
        )}
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-4">
          {photos.slice(0, 8).map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => setLightboxAt(i)}
              aria-label={`Open menu photo ${i + 1} of ${photos.length}`}
              className="aspect-[3/4] rounded-lg overflow-hidden bg-gray-100 border border-blue-brand/10 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-brand"
            >
              <img src={u} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover"
                onError={e => { e.currentTarget.parentElement.style.display = 'none' }} />
            </button>
          ))}
        </div>
      )}
      {lightboxAt !== null && (
        <PhotoLightbox urls={photos} startIndex={lightboxAt} alt={`${title} menu`} onClose={() => setLightboxAt(null)} />
      )}

      {shownGroups.length > 0 && (
        <div className="flex flex-col gap-4">
          {shownGroups.map(g => (
            <div key={g.section || 'menu'}>
              {g.section && <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5">{g.section}</h3>}
              <ul className="flex flex-col divide-y divide-blue-brand/5">
                {g.items.map((it, i) => (
                  <li key={`${it.name}-${i}`} className="py-2 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0D1B3E]">{it.name}</div>
                      {it.description && <div className="text-xs text-gray-500 mt-0.5">{it.description}</div>}
                    </div>
                    {it.price != null && <div className="text-sm font-semibold text-[#0D1B3E] whitespace-nowrap">{money(Number(it.price))}</div>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {hidden > 0 && (
            <button type="button" onClick={() => setExpanded(true)} className="self-start text-sm font-semibold text-blue-brand hover:underline">
              Show all {items.length} items
            </button>
          )}
        </div>
      )}

      {(pdfs.length > 0 || menuUrl) && (
        <div className="flex flex-wrap gap-2 mt-4">
          {pdfs.slice(0, 3).map((u, i) => (
            <a key={u} href={u} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-brand border border-blue-brand/20 rounded-pill px-3 py-1.5 hover:bg-blue-tint">
              <FileText size={14} aria-hidden="true" /> {pdfs.length > 1 ? `Menu PDF ${i + 1}` : 'Menu PDF'}
            </a>
          ))}
          {menuUrl && (
            <a href={menuUrl} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-brand border border-blue-brand/20 rounded-pill px-3 py-1.5 hover:bg-blue-tint">
              <ExternalLink size={14} aria-hidden="true" /> Full menu on their site
            </a>
          )}
        </div>
      )}

      <p className="text-[11px] text-gray-400 mt-3">
        From the restaurant’s own website{asOf ? `, ${asOf}` : ''}. Prices and items may have changed.
      </p>
    </div>
  )
}
