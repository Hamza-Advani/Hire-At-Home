import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type AuthState } from '../lib/auth'
import { callProtected } from '../lib/edge'
import { UserFacingError } from '../lib/errors'
import { isBackendConfigured } from '../lib/env'
import { breadcrumb, captureError, setMonitoringUser } from '../lib/monitoring'
import { getSupabase, requireSupabase } from '../lib/supabase'
import type { Profile, Role } from '../lib/types'


async function fetchProfile(): Promise<Profile | null> {
  const supabase = await getSupabase()
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_my_profile')
  if (error) throw error
  const row = (data as Array<{ id: string; full_name: string | null; role: Role; phone: string | null }>)?.[0]
  return row ? { id: row.id, fullName: row.full_name, role: row.role, phone: row.phone } : null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isBackendConfigured)

  const loadProfile = useCallback(async () => {
    try {
      setProfile(await fetchProfile())
    } catch (err) {
      captureError(err, { where: 'loadProfile' })
      setProfile(null)
    }
  }, [])

  useEffect(() => {
    if (!isBackendConfigured) return
    let active = true
    let unsubscribe: (() => void) | undefined
    void getSupabase().then(async (supabase) => {
      if (!supabase || !active) return
      const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
        setSession(next)
        setMonitoringUser(next?.user.id ?? null)
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') void loadProfile()
        if (event === 'SIGNED_OUT') setProfile(null)
      })
      unsubscribe = () => sub.subscription.unsubscribe()
      const { data } = await supabase.auth.getSession()
      if (!active) return
      setSession(data.session)
      if (data.session) await loadProfile()
      if (active) setLoading(false)
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [loadProfile])

  const requestOtp = useCallback<AuthState['requestOtp']>(async ({ email, role, fullName, captchaToken }) => {
    breadcrumb('auth', 'otp requested', { role })
    await callProtected('otp', captchaToken, {
      email: email.trim().toLowerCase(),
      role,
      fullName: fullName.trim() || undefined,
      redirectTo: `${window.location.origin}/dashboard`,
    })
  }, [])

  const verifyOtp = useCallback<AuthState['verifyOtp']>(async (email, code) => {
    breadcrumb('auth', 'otp verify attempted')
    const { error } = await (await requireSupabase()).auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    })
    if (error) {
      breadcrumb('auth', 'otp verify failed', { status: error.status })
      throw new UserFacingError(
        error.status === 429
          ? 'Too many attempts. Please wait a few minutes.'
          : 'That code is wrong or has expired. Check the latest email or request a new code.',
        error.status,
      )
    }
    breadcrumb('auth', 'signed in')
  }, [])

  const signOut = useCallback(async () => {
    breadcrumb('auth', 'sign out')
    await (await getSupabase())?.auth.signOut()
    setProfile(null)
  }, [])

  const value = useMemo<AuthState>(
    () => ({ session, profile, loading, requestOtp, verifyOtp, signOut, refreshProfile: loadProfile }),
    [session, profile, loading, requestOtp, verifyOtp, signOut, loadProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

