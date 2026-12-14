// turnstile-verify: the single server-side gate for HireAtHome's protected forms.
//
// POST { action, token, payload }
//   action "otp"        sign-in / sign-up: email OTP (rate limit 5 per 15 min per email)
//   action "booking"    employer requests a booking (10 per hour per user)
//   action "review"     review after a completed booking (10 per hour per user)
//   action "complaint"  complaint form (5 per hour per user)
//   action "verify"     just verify a token (for any other form)
//
// Every call must carry a valid Cloudflare Turnstile token, checked here with
// the secret key. Booking, review and complaint also need the user's JWT;
// the user id always comes from the verified JWT, never from the request body.
// Business rules and rate limits are enforced again inside Postgres.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { verifyTurnstile } from '../_shared/turnstile.ts'
import * as v from '../_shared/validate.ts'

const ACTIONS = ['otp', 'booking', 'review', 'complaint', 'verify'] as const
type Action = (typeof ACTIONS)[number]

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

function json(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  })
}

function clientIp(req: Request): string | null {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    null
  )
}

// Map Postgres errors raised by our SQL functions to HTTP responses. Messages
// from those functions are written for end users; anything else is generic.
function fromDbError(error: { code?: string; message?: string }): HttpError {
  const msg = error.message ?? 'Request failed.'
  switch (error.code) {
    case '54000':
      return new HttpError(429, msg)
    case '42501':
      return new HttpError(403, msg)
    case 'P0002':
      return new HttpError(404, msg)
    case '22023':
    case '23505':
    case '23514':
      return new HttpError(400, msg)
    default:
      console.error('db error', error.code, msg)
      return new HttpError(500, 'Something went wrong. Please try again.')
  }
}

async function requireUser(req: Request, admin: SupabaseClient): Promise<string> {
  const auth = req.headers.get('authorization') ?? ''
  const jwt = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : ''
  if (!jwt) throw new HttpError(401, 'Please sign in first.')
  const { data, error } = await admin.auth.getUser(jwt)
  if (error || !data.user) throw new HttpError(401, 'Your session has expired. Please sign in again.')
  return data.user.id
}

async function handleOtp(payload: Record<string, unknown>, admin: SupabaseClient) {
  const email = v.email(payload.email)
  const role = v.oneOf(payload.role ?? 'employer', 'Account type', ['employer', 'worker'] as const)
  const fullName = v.optionalStr(payload.fullName, 'Name', 80)
  const redirectTo = v.optionalStr(payload.redirectTo, 'Redirect', 300)

  const { data: allowed, error } = await admin.rpc('check_rate_limit', {
    p_key: email,
    p_action: 'otp',
    p_limit: 5,
    p_window_seconds: 900,
  })
  if (error) throw fromDbError(error)
  if (!allowed) throw new HttpError(429, 'Too many codes requested. Please wait 15 minutes and try again.')

  const { error: otpError } = await admin.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      data: { role, ...(fullName ? { full_name: fullName } : {}) },
      ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
    },
  })
  if (otpError) {
    console.error('otp send failed', otpError.status, otpError.message)
    throw new HttpError(
      otpError.status === 429 ? 429 : 502,
      otpError.status === 429
        ? 'Too many codes requested. Please wait a few minutes.'
        : 'We could not send the code. Please try again shortly.',
    )
  }
  return { ok: true }
}

async function handleBooking(userId: string, p: Record<string, unknown>, admin: SupabaseClient) {
  const { data, error } = await admin.rpc('create_booking', {
    p_employer: userId,
    p_worker: v.uuid(p.workerId, 'Worker'),
    p_service_id: v.int(p.serviceId, 'Service', 1, 100000),
    p_area_id: v.int(p.areaId, 'Area', 1, 100000),
    p_scheduled_for: v.isoDate(p.scheduledFor, 'Date and time'),
    p_notes: v.optionalStr(p.notes, 'Notes', 500),
    p_duration_hours: v.durationHours(p.durationHours),
  })
  if (error) throw fromDbError(error)
  return { ok: true, id: data as string }
}

async function handleReview(userId: string, p: Record<string, unknown>, admin: SupabaseClient) {
  const { data, error } = await admin.rpc('submit_review', {
    p_reviewer: userId,
    p_booking: v.uuid(p.bookingId, 'Booking'),
    p_rating: v.int(p.rating, 'Rating', 1, 5),
    p_comment: v.optionalStr(p.comment, 'Comment', 1000),
    p_tags: v.tags(p.tags),
  })
  if (error) throw fromDbError(error)
  return { ok: true, id: data as string }
}

async function handleComplaint(userId: string, p: Record<string, unknown>, admin: SupabaseClient) {
  const { data, error } = await admin.rpc('submit_complaint', {
    p_reporter: userId,
    p_booking: v.optionalUuid(p.bookingId, 'Booking'),
    p_subject: v.str(p.subject, 'Subject', 3, 120),
    p_message: v.str(p.message, 'Message', 10, 2000),
  })
  if (error) throw fromDbError(error)
  return { ok: true, id: data as string }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' }, origin)

  try {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      console.error('turnstile-verify: Supabase env is incomplete')
      throw new HttpError(500, 'Service is not configured.')
    }

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      throw new HttpError(400, 'Invalid request.')
    }
    if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid request.')

    const action = v.oneOf(body.action, 'Action', ACTIONS) as Action
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<
      string,
      unknown
    >

    const captcha = await verifyTurnstile(body.token, clientIp(req))
    if (!captcha.success) {
      return json(403, { error: 'Security check failed. Please complete the check and try again.' }, origin)
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })

    switch (action) {
      case 'verify':
        return json(200, { ok: true }, origin)
      case 'otp':
        return json(200, await handleOtp(payload, admin), origin)
      case 'booking':
        return json(200, await handleBooking(await requireUser(req, admin), payload, admin), origin)
      case 'review':
        return json(200, await handleReview(await requireUser(req, admin), payload, admin), origin)
      case 'complaint':
        return json(200, await handleComplaint(await requireUser(req, admin), payload, admin), origin)
    }
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message }, origin)
    if (err instanceof v.ValidationError) return json(400, { error: err.message }, origin)
    console.error('turnstile-verify: unexpected error', err)
    return json(500, { error: 'Something went wrong. Please try again.' }, origin)
  }
})
