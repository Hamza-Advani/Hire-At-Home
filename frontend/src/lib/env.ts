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
} as const

/** True when the Supabase backend is configured. */
export const isBackendConfigured = Boolean(config.supabaseUrl && config.supabaseKey)

/**
 * Bundled test fixtures (fictional workers) are used only by the E2E build
 * (`vite build --mode e2e`) and by local development without a backend.
 * A production build never contains them: Vite replaces MODE and DEV with
 * constants, so the fixture import is dropped from the bundle.
 */
export const useTestFixtures = import.meta.env.MODE === 'e2e' || (import.meta.env.DEV && !isBackendConfigured)

/** Shown when the backend is not reachable or not configured. No "demo" wording. */
export const SERVICE_UNAVAILABLE = 'HireAtHome is temporarily unavailable. Please try again in a few minutes.'
