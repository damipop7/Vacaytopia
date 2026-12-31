// Self-service privacy tools for Profile → Account:
//   exportMyData()    — everything Vtopia holds about the signed-in user, as JSON
//   deleteMyAccount() — calls delete_my_account() (migration 043)
// What's collected and why is documented in docs/legal/data-inventory.md —
// keep EXPORT_TABLES in step with it.

// Columns that point at a user but are deliberately not exported (accountData.test.jsx
// fails if a migration adds a user column that is in neither list).
export const NOT_EXPORTED = {
  'itinerary_generation_log.user_id': 'rate-limit counter, server only, no content',
  'ad_contracts.created_by': 'the admin who wrote the contract, not the visitor',
}

// [label in the file, table, column holding the user's id]
export const EXPORT_TABLES = [
  ['profile', 'profiles', 'id'],
  ['interest_quiz', 'quiz_results', 'user_id'],
  ['saved_places', 'wishlists', 'user_id'],
  ['places_been', 'experience_visits', 'user_id'],
  ['itineraries', 'itineraries', 'user_id'],
  ['bookings', 'bookings', 'user_id'],
  ['reviews', 'reviews', 'user_id'],
  ['trips_created', 'trips', 'created_by'],
  ['trip_memberships', 'trip_members', 'user_id'],
  ['trip_places_added', 'trip_experiences', 'added_by'],
  ['trip_votes', 'trip_experience_votes', 'user_id'],
  ['trip_activity', 'trip_activity', 'user_id'],
  ['guide_profile', 'guides', 'user_id'],
  ['guide_applications', 'guide_applications', 'user_id'],
  ['listing_claims', 'experience_claims', 'user_id'],
]

/** Browser-only Vtopia data (never sent to us) — included so the export is complete. */
export function deviceData(storage = globalThis) {
  const out = {}
  for (const [kind, store] of [['local', storage.localStorage], ['session', storage.sessionStorage]]) {
    if (!store) continue
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (!key?.startsWith('vtopia_')) continue
      const raw = store.getItem(key)
      let value = raw
      try { value = JSON.parse(raw) } catch { /* keep the string */ }
      out[`${kind}:${key}`] = value
    }
  }
  return out
}

export async function exportMyData(client, user, storage = globalThis) {
  if (!user?.id) throw new Error('Sign in to download your data')
  const data = {
    exported_at: new Date().toISOString(),
    about: 'Everything Vtopia stores about your account, plus the Vtopia data saved in this browser. See vtopia.world/privacy.',
    account: {
      id: user.id,
      email: user.email ?? null,
      created_at: user.created_at ?? null,
      sign_in_methods: user.app_metadata?.providers ?? (user.app_metadata?.provider ? [user.app_metadata.provider] : []),
    },
  }
  const failed = []
  await Promise.all(EXPORT_TABLES.map(async ([label, table, column]) => {
    const { data: rows, error } = await client.from(table).select('*').eq(column, user.id)
    if (error) { failed.push(label); data[label] = []; return }
    data[label] = rows ?? []
  }))
  // Budget contributions are keyed by trip membership, not by user
  const memberIds = (data.trip_memberships ?? []).map(m => m.id).filter(Boolean)
  if (memberIds.length) {
    const { data: rows, error } = await client.from('trip_budget_contributions').select('*').in('member_id', memberIds)
    if (error) failed.push('trip_budget_contributions')
    data.trip_budget_contributions = error ? [] : rows ?? []
  } else {
    data.trip_budget_contributions = []
  }
  data.on_this_device = deviceData(storage)
  if (failed.length) data.could_not_load = failed.sort()
  return data
}

export function exportFileName(date = new Date()) {
  return `vtopia-my-data-${date.toISOString().slice(0, 10)}.json`
}

/** Saves an object as a .json download in the browser. */
export function downloadJson(obj, filename, doc = document) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = doc.createElement('a')
  a.href = url
  a.download = filename
  doc.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Removes Vtopia's own browser keys (sign-out clears the session itself). */
export function clearDeviceData(storage = globalThis) {
  for (const store of [storage.localStorage, storage.sessionStorage]) {
    if (!store) continue
    const keys = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k?.startsWith('vtopia_')) keys.push(k)
    }
    keys.forEach(k => store.removeItem(k))
  }
}

/** → { ok: true } or { ok: false, message } with the database's explanation. */
export async function deleteMyAccount(client) {
  const { error } = await client.rpc('delete_my_account')
  if (!error) return { ok: true }
  return { ok: false, message: error.message || 'Could not delete your account. Email privacy@vtopia.world.' }
}
