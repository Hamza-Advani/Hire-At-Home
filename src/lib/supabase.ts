import type { SupabaseClient } from '@supabase/supabase-js'
import { config, isBackendConfigured } from './env'

/**
 * The browser Supabase client, created with the publishable key only and
 * loaded with a dynamic import so supabase-js is not in the first-paint
 * bundle. Resolves to null in demo mode (no key configured): read-only sample
 * data is shown and actions that need an account are disabled.
 */
let clientPromise: Promise<SupabaseClient> | null = null

export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isBackendConfigured) return Promise.resolve(null)
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }),
  )
  return clientPromise
}

export class BackendUnavailableError extends Error {
  constructor() {
    super('This action needs the live backend, which is not connected yet. You are viewing sample data.')
    this.name = 'BackendUnavailableError'
  }
}

export async function requireSupabase(): Promise<SupabaseClient> {
  const client = await getSupabase()
  if (!client) throw new BackendUnavailableError()
  return client
}
