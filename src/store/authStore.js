import { create } from 'zustand'
import { supabase } from '../lib/supabase'
import { getAuthCallbackUrl } from '../lib/appUrl'
import { getResetRedirectUrl } from '../lib/passwordReset'

export const useAuthStore = create((set, get) => ({
  user:    null,
  profile: null,
  loading: true,

  // Called once on app mount — listens for auth state changes
  init: async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        set({ user: session.user })
        try { await get().fetchProfile(session.user.id) } catch { /* non-fatal */ }
      } else {
        set({ user: null, profile: null })
      }
    } catch {
      set({ user: null, profile: null })
    } finally {
      set({ loading: false })
    }

    // FIX: store the unsubscribe handle so we don't leak listeners on HMR
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        set({ user: session.user })
        // Deferred: Supabase holds its auth lock while this callback runs, so
        // calling it back here (fetchProfile → auth.getUser) deadlocked the call
        // that fired the event — updateUser() for a password reset never returned.
        setTimeout(() => { get().fetchProfile(session.user.id).catch(() => { /* non-fatal */ }) }, 0)
      } else {
        set({ user: null, profile: null })
      }
    })

    // Return cleanup — React StrictMode / HMR calls init twice; this prevents double listeners
    return () => subscription.unsubscribe()
  },

  fetchProfile: async (userId) => {
    if (!userId) return
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    const { data: { user } } = await supabase.auth.getUser()
    set(state => ({
      user: user ?? state.user,
      profile: profile ?? null,
    }))
  },

  signUp: async ({ email, password, firstName, lastName }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { first_name: firstName, last_name: lastName },
        // The confirmation link lands on /auth/callback, which sends new users to /interests
        emailRedirectTo: getAuthCallbackUrl(),
      }
    })
    if (error) throw error
    return data
  },

  resendConfirmation: async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: getAuthCallbackUrl() },
    })
    if (error) throw error
  },

  signIn: async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  signInWithIdToken: async (idToken) => {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    })
    if (error) throw error
    return data
  },

  // Emails a reset link. Supabase answers the same whether or not the account
  // exists; only rate limits and outages come back as errors.
  requestPasswordReset: async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: getResetRedirectUrl() })
    if (error?.status === 429) throw new Error('Too many reset requests. Wait a few minutes and try again.')
    if (error) throw error
  },

  // Sets a new password for the signed-in user (the reset link signs them in).
  updatePassword: async (password) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  },

  // FIX: clear state first so UI updates immediately, then call Supabase
  signOut: async () => {
    set({ user: null, profile: null })
    await supabase.auth.signOut()
  },

  updateProfile: async (updates) => {
    const { user } = get()
    if (!user) throw new Error('Not authenticated')
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single()
    if (error) throw error
    set({ profile: data })
    return data
  },
}))
