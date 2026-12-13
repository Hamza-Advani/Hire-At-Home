import type { SupabaseClient } from '@supabase/supabase-js'
import { config, isBackendConfigured, SERVICE_UNAVAILABLE } from './env'

/**
 * The browser Supabase client, created with the publishable key only and
 * loaded with a dynamic import so supabase-js is not in the first-paint
 * bundle. Resolves to null when the backend is not configured.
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
    super(SERVICE_UNAVAILABLE)
    this.name = 'BackendUnavailableError'
  }
}

export async function requireSupabase(): Promise<SupabaseClient> {
  const client = await getSupabase()
  if (!client) throw new BackendUnavailableError()
  return client
}
