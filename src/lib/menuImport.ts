import type { MenuItem } from './menuParse'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (v: unknown, n: number) => {
  if (v === null || v === undefined) return null
  const t = String(v).replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, n) : null
}

/**
 * Checks a results file written in a Claude Code session (photo menus read by
 * hand) before it is saved: [{ experience_id, items: [{section,name,description,price}] }].
 * Bad rows are reported, not saved; prices outside 0–500 become null.
 */
export function validateImportedMenu(input: unknown): { rows: { experience_id: string; items: MenuItem[] }[]; rejected: string[] } {
  const rows: { experience_id: string; items: MenuItem[] }[] = []
  const rejected: string[] = []
  if (!Array.isArray(input)) return { rows, rejected: ['file is not a JSON array'] }
  input.forEach((r, i) => {
    const id = (r as { experience_id?: unknown })?.experience_id
    const raw = (r as { items?: unknown })?.items
    if (typeof id !== 'string' || !UUID.test(id)) { rejected.push(`row ${i + 1}: bad experience_id`); return }
    if (!Array.isArray(raw)) { rejected.push(`row ${i + 1}: items is not a list`); return }
    const items: MenuItem[] = []
    for (const it of raw.slice(0, 400)) {
      const name = str((it as Record<string, unknown>)?.name, 120)
      if (!name) continue
      const p = Number((it as Record<string, unknown>)?.price)
      items.push({
        section: str((it as Record<string, unknown>)?.section, 80),
        name,
        description: str((it as Record<string, unknown>)?.description, 300),
        price: Number.isFinite(p) && p > 0 && p <= 500 ? Math.round(p * 100) / 100 : null,
      })
    }
    if (!items.length) { rejected.push(`row ${i + 1}: no usable items`); return }
    rows.push({ experience_id: id, items })
  })
  return { rows, rejected }
}
