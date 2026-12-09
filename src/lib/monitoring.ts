import { config } from './env'

/**
 * Sentry error monitoring, loaded lazily after first paint so it never slows
 * down the initial page load. Events raised before it loads are queued.
 */
type SentryModule = typeof import('@sentry/react')

let sentry: SentryModule | null = null
let loading: Promise<void> | null = null
const queue: Array<(s: SentryModule) => void> = []

function run(fn: (s: SentryModule) => void) {
  if (!config.sentryDsn) return
  if (sentry) fn(sentry)
  else if (queue.length < 50) queue.push(fn)
}

/** Load and initialise Sentry when a DSN is configured. */
export function initMonitoring(): Promise<void> {
  if (!config.sentryDsn) return Promise.resolve()
  if (loading) return loading
  loading = import('@sentry/react').then((S) => {
    S.init({
      dsn: config.sentryDsn,
      environment: import.meta.env.MODE,
      release: import.meta.env.VITE_APP_VERSION as string | undefined,
      // Errors only: no performance tracing or session replay, to keep the
      // bundle small and to avoid recording what users type.
      tracesSampleRate: 0,
      beforeBreadcrumb(crumb) {
        // Drop query strings, which may contain emails or tokens.
        if (crumb.category === 'fetch' || crumb.category === 'xhr') {
          const url = typeof crumb.data?.url === 'string' ? crumb.data.url.split('?')[0] : undefined
          return { ...crumb, data: { ...crumb.data, url } }
        }
        return crumb
      },
    })
    sentry = S
    queue.splice(0).forEach((fn) => fn(S))
  })
  return loading
}

/** Load monitoring once the browser is idle (or after 3 s at the latest). */
export function initMonitoringWhenIdle(): void {
  if (!config.sentryDsn) return
  const start = () => void initMonitoring().catch(() => undefined)
  // Sentry is the largest script (about 150 KB gzipped). Start it a few seconds
  // after the page has loaded, in idle time, so it never competes with first
  // render or early taps on slow phones. Errors before then are queued above.
  const schedule = () =>
    setTimeout(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 5000 })
      else start()
    }, 4000)
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })
}

export type BreadcrumbCategory = 'auth' | 'booking' | 'review' | 'complaint' | 'admin'

/** Record a user action so error reports show what led up to them. */
export function breadcrumb(category: BreadcrumbCategory, message: string, data?: Record<string, unknown>) {
  run((S) => S.addBreadcrumb({ category, message, level: 'info', data }))
}

/** Report an unexpected error. Expected, user-facing errors should not be sent. */
export function captureError(error: unknown, context?: Record<string, unknown>): void {
  if (import.meta.env.DEV) console.error(error, context)
  run((S) => S.captureException(error, context ? { extra: context } : undefined))
}

export function setMonitoringUser(id: string | null): void {
  run((S) => S.setUser(id ? { id } : null))
}
