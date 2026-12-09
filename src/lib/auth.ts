import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Profile, Role } from './types'

export interface AuthState {
  session: Session | null
  profile: Profile | null
  /** True until the stored session (if any) and profile have loaded. */
  loading: boolean
  requestOtp: (args: { email: string; role: Role; fullName: string; captchaToken: string }) => Promise<void>
  verifyOtp: (email: string, code: string) => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
