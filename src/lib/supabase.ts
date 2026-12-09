import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { config, isBackendConfigured } from './env'

/**
 * The browser Supabase client, created with the publishable key only.
 * null in demo mode (no key configured), in which case read-only sample data
 * from src/data is shown and actions that need an account are disabled.
 */
export const supabase: SupabaseClient | null = isBackendConfigured
  ? createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null

export class BackendUnavailableError extends Error {
  constructor() {
    super('This action needs the live backend, which is not connected yet. You are viewing sample data.')
    this.name = 'BackendUnavailableError'
  }
}

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new BackendUnavailableError()
  return supabase
}
