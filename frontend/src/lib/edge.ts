import { UserFacingError } from './errors'
import { requireSupabase } from './supabase'

export type ProtectedAction = 'otp' | 'booking' | 'review' | 'complaint' | 'verify'

/**
 * Call the turnstile-verify Edge Function. The function checks the Turnstile
 * token server-side, applies rate limits and (for signed-in actions) takes the
 * user id from the session JWT that supabase-js attaches automatically.
 */
export async function callProtected<T = { ok: true; id?: string }>(
  action: ProtectedAction,
  token: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const client = await requireSupabase()
  const { data, error } = await client.functions.invoke<T>('turnstile-verify', {
    body: { action, token, payload },
  })
  if (!error) return data as T

  // Checked by name so supabase-js error classes need not be imported here.
  const name = (error as { name?: string }).name
  if (name === 'FunctionsHttpError') {
    const res = (error as { context: Response }).context
    let message = 'Something went wrong. Please try again.'
    try {
      const body = (await res.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // keep the generic message
    }
    throw new UserFacingError(message, res.status)
  }
  if (name === 'FunctionsFetchError') {
    throw new UserFacingError('Could not reach the server. Check your connection and try again.')
  }
  throw error
}
