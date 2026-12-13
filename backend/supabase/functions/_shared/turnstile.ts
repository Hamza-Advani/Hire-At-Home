// Server-side Cloudflare Turnstile verification.
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export interface TurnstileResult {
  success: boolean
  errorCodes: string[]
}

export async function verifyTurnstile(
  token: unknown,
  remoteIp: string | null,
  secret = Deno.env.get('TURNSTILE_SECRET_KEY'),
): Promise<TurnstileResult> {
  if (!secret) {
    // Fail closed: a missing secret must never let requests through.
    console.error('turnstile: TURNSTILE_SECRET_KEY is not set')
    return { success: false, errorCodes: ['missing-input-secret'] }
  }
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) {
    return { success: false, errorCodes: ['missing-input-response'] }
  }

  const form = new FormData()
  form.append('secret', secret)
  form.append('response', token)
  if (remoteIp) form.append('remoteip', remoteIp)
  form.append('idempotency_key', crypto.randomUUID())

  try {
    const res = await fetch(SITEVERIFY_URL, { method: 'POST', body: form })
    if (!res.ok) return { success: false, errorCodes: [`http-${res.status}`] }
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] }
    return { success: data.success === true, errorCodes: data['error-codes'] ?? [] }
  } catch (err) {
    console.error('turnstile: siteverify request failed', err)
    return { success: false, errorCodes: ['internal-error'] }
  }
}
