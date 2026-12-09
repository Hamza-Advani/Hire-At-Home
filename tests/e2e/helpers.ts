import type { Page } from '@playwright/test'

/**
 * Collect console errors and uncaught page errors. Third-party noise that is
 * outside our control (for example Turnstile's own iframe warnings) is ignored.
 */
export function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = []
  const ignored = [/challenges\.cloudflare\.com/i, /tile\.openstreetmap\.org/i, /favicon/i]
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = `${msg.text()} ${msg.location().url ?? ''}`
    if (!ignored.some((re) => re.test(text))) errors.push(text)
  })
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}
