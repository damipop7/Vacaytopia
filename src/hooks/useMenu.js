import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** The venue's menu, collected free from its own website (scripts/fetchMenus.ts). */
export function useMenu(experienceId) {
  return useQuery({
    queryKey: ['menu', experienceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('experience_menus')
        .select('menu_url, photo_urls, pdf_urls, items, price_min, price_max, fetched_at')
        .eq('experience_id', experienceId)
        .maybeSingle()
      // No menu (or the table isn't set up yet): show nothing rather than an error
      if (error) return null
      return data
    },
    enabled: !!experienceId,
    staleTime: 1000 * 60 * 60,
  })
}

/** Items grouped by section, keeping the menu's order. */
export function groupMenuItems(items) {
  const groups = []
  for (const it of Array.isArray(items) ? items : []) {
    if (!it?.name) continue
    const key = it.section || ''
    let g = groups[groups.length - 1]
    if (!g || g.section !== key) { g = groups.find(x => x.section === key); if (!g) { g = { section: key, items: [] }; groups.push(g) } }
    g.items.push(it)
  }
  return groups
}

/** The first `limit` items across groups (groups left empty are dropped). */
export function limitMenuGroups(groups, limit) {
  const out = []
  let left = limit
  for (const g of groups) {
    if (left <= 0) break
    const take = g.items.slice(0, left)
    left -= take.length
    out.push({ ...g, items: take })
  }
  return out
}
