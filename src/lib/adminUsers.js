/**
 * Admin dashboard → Users: change a role, delete an account.
 *
 * Both report failures instead of assuming success. "Set role" used to ignore
 * the response: when row-level security matched no rows, Supabase returned no
 * error, the page showed the new role, and it reverted on reload.
 */

export const ROLES = ['user', 'guide', 'admin', 'partner']

const NOT_SAVED =
  'Role not saved: the database refused the change. Apply migration 034_admin_user_management.sql, then try again.'

/** Updates a user's role; resolves the saved role, or throws a readable Error. */
export async function updateUserRole(supabase, id, role) {
  if (!ROLES.includes(role)) throw new Error(`Unknown role "${role}"`)
  const { data, error } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', id)
    .select('id, role')
  if (error) throw new Error(error.message || NOT_SAVED)
  // Zero rows back = RLS filtered the update out; nothing was saved
  if (!data || data.length === 0 || data[0].role !== role) throw new Error(NOT_SAVED)
  return data[0].role
}

/** Deletes a user account (admin_delete_user RPC); throws a readable Error. */
export async function deleteUser(supabase, id) {
  const { error } = await supabase.rpc('admin_delete_user', { target: id })
  if (!error) return
  if (error.code === 'PGRST202' || /admin_delete_user/.test(error.message || '')) {
    throw new Error('Delete isn’t set up yet: apply migration 034_admin_user_management.sql.')
  }
  throw new Error(error.message || 'Could not delete this user.')
}
