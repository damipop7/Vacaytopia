import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

const NONE = [] // stable empty list, so memos don't rebuild every render

/**
 * Places the signed-in user marked "Been here" (migration 044), with their
 * "Loved it" / "Not for me" answer. Synced to the account so the feed knows on
 * every device; only the user can read their rows. Guests get nothing saved.
 */
export function useVisits() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const key = ['visits', user?.id]

  const { data = NONE, error } = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('experience_visits')
        .select('experience_id, loved, visited_at')
        .eq('user_id', user.id)
      if (error) throw error
      return data ?? []
    },
    staleTime: 1000 * 60 * 5,
  })

  const visits = useMemo(() => new Map(data.map(v => [v.experience_id, v])), [data])

  const save = useMutation({
    mutationFn: async ({ id, loved = null }) => {
      const { data: rows, error } = await supabase
        .from('experience_visits')
        .upsert({ user_id: user.id, experience_id: id, loved }, { onConflict: 'user_id,experience_id' })
        .select('experience_id, loved, visited_at')
      if (error) throw error
      // RLS-filtered writes return no error: only rows back mean it saved
      if (!rows?.length) throw new Error('Couldn’t save that. Try again.')
      return rows[0]
    },
    onSuccess: row => qc.setQueryData(key, (cur = []) => [...cur.filter(v => v.experience_id !== row.experience_id), row]),
  })

  const remove = useMutation({
    mutationFn: async id => {
      const { error } = await supabase.from('experience_visits').delete().eq('user_id', user.id).eq('experience_id', id)
      if (error) throw error
      return id
    },
    onSuccess: id => qc.setQueryData(key, (cur = []) => cur.filter(v => v.experience_id !== id)),
  })

  return {
    canSync: !!user,
    visits,
    hasBeen: id => visits.has(id),
    markVisited: (id, loved = null) => save.mutateAsync({ id, loved }),
    unmarkVisited: id => remove.mutateAsync(id),
    error: error || save.error || remove.error || null,
  }
}
