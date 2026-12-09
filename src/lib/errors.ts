import { BackendUnavailableError } from './supabase'

/** Turn any thrown value into a short message that is safe to show users. */
export function friendlyError(err: unknown): string {
  if (err instanceof BackendUnavailableError) return err.message
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'You appear to be offline. Check your connection and try again.'
  }
  if (err && typeof err === 'object') {
    const e = err as { status?: number; message?: string; userMessage?: string }
    if (e.userMessage) return e.userMessage
    if (e.status === 401) return 'Your session has expired. Please sign in again.'
    if (e.status === 429) return 'Too many attempts. Please wait a little and try again.'
  }
  return 'Something went wrong. Please try again in a moment.'
}

/** An error whose message was written for end users (safe to display as-is). */
export class UserFacingError extends Error {
  userMessage: string
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'UserFacingError'
    this.userMessage = message
    this.status = status
  }
}
