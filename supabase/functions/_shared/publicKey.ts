/**
 * Is this the project's public (anon / publishable) API key?
 *
 * Redeployed functions now get the new `sb_publishable_…` key as
 * SUPABASE_ANON_KEY, while the website still sends the legacy anon JWT, so an
 * exact match alone broke AI chat and AI search (2026-12-24). Accept either:
 *  - an exact match with the runtime's key, or
 *  - a legacy anon JWT for THIS project (role "anon", ref = our project).
 *
 * The signature isn't verified, and that's fine: the anon key is public (it
 * ships in the site's JavaScript), so this gate only filters stray traffic.
 * Real abuse protection is the per-visitor rate limit (aiLimits.ts).
 */
export function isPublicKey(apikey: string | null, runtimeKey: string, supabaseUrl: string): boolean {
  if (!apikey) return false
  if (runtimeKey && apikey === runtimeKey) return true
  const ref = projectRef(supabaseUrl)
  const parts = apikey.split('.')
  if (!ref || parts.length !== 3) return false
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)))
    return payload?.role === 'anon' && payload?.ref === ref
  } catch {
    return false
  }
}

/** "https://abcd.supabase.co" → "abcd" */
export function projectRef(supabaseUrl: string): string | null {
  const m = /^https:\/\/([a-z0-9]+)\.supabase\.co/i.exec(supabaseUrl || '')
  return m ? m[1] : null
}
