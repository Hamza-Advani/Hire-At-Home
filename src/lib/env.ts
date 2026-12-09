/**
 * Public runtime configuration (Vite injects VITE_* values at build time).
 * Only publishable values live here; secrets never reach the browser.
 */
const env = import.meta.env

export const config = {
  supabaseUrl: (env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
  supabaseKey: (env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '',
  turnstileSiteKey: (env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '',
  sentryDsn: (env.VITE_SENTRY_DSN as string | undefined)?.trim() ?? '',
  siteUrl: 'https://hire-at-home.vercel.app',
  whatsappNumber: '923092827646',
} as const

/** True when the Supabase backend is configured. Otherwise the site runs in demo mode. */
export const isBackendConfigured = Boolean(config.supabaseUrl && config.supabaseKey)
