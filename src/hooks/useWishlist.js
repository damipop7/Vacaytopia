import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/authStore'

export function useWishlist() {
  const { user } = useAuthStore()
  const queryClient = useQueryClient()
  const navigate    = useNavigate()
  const location    = useLocation()

  const { data: wishlist = [], isLoading } = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn:  async () => {
      if (!user) return []
      const { data, error } = await supabase
        .from('wishlists')
        .select('experience_id, experiences(*)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }) // newest first: "Recently saved"
      if (error) throw error
      // Listings hidden by RLS (inactive, e.g. non-KC) come back as null — drop them
      return data.map(w => w.experiences).filter(Boolean)
    },
    enabled: !!user,
  })

  const savedIds = wishlist.map(e => e?.id).filter(Boolean)

  const toggle = useMutation({
    mutationFn: async (experienceId) => {
      const isSaved = savedIds.includes(experienceId)
      // Supabase reports failures in { error } rather than throwing; throw so the
      // mutation fails instead of reporting a save that never happened.
      const { error } = isSaved
        ? await supabase.from('wishlists')
            .delete()
            .eq('user_id', user.id)
            .eq('experience_id', experienceId)
        : await supabase.from('wishlists')
            .insert({ user_id: user.id, experience_id: experienceId })
      if (error) throw new Error(error.message || 'Could not update your saved list')
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist', user?.id] })
      queryClient.invalidateQueries({ queryKey: ['user-prefs', user?.id] })
    },
    onError: (err) => {
      console.error('Wishlist toggle failed:', err.message)
    },
  })

  return {
    wishlist,
    savedIds,
    isLoading,
    // Signed out: saving needs an account, so go sign in and come back here.
    toggleSave:  (id) => {
      if (!user) {
        navigate('/auth', { state: { from: location, reason: 'save', tab: 'login' } })
        return
      }
      toggle.mutate(id)
    },
    isSaved:     (id) => savedIds.includes(id),
    isSaving:    toggle.isPending,
    saveError:   toggle.error ? 'Couldn’t update your saved list — try again' : null,
  }
}
