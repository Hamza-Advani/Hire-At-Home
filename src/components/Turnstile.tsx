import { useEffect, useRef, useState } from 'react'
import { config } from '../lib/env'

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.defer = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing')))
    s.onerror = () => {
      scriptPromise = null
      reject(new Error('Could not load the security check'))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

interface Props {
  /** Called with a fresh token, or null when it expires or fails. */
  onToken: (token: string | null) => void
  /** Turnstile "action" label, shown in Cloudflare analytics. */
  action: string
  /** Change this value to reset the widget (for example after a failed submit). */
  resetKey?: number
}

/**
 * Cloudflare Turnstile widget (managed mode is configured on the site key).
 * The token is verified server-side by the turnstile-verify Edge Function.
 */
export function Turnstile({ onToken, action, resetKey = 0 }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    onTokenRef.current = onToken
  }, [onToken])

  useEffect(() => {
    if (!config.turnstileSiteKey || !el.current) return
    let cancelled = false
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !el.current) return
        widgetId.current = ts.render(el.current, {
          sitekey: config.turnstileSiteKey,
          action,
          theme: 'light',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => {
            onTokenRef.current(null)
            return false
          },
        })
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current)
      widgetId.current = null
    }
  }, [action])

  useEffect(() => {
    if (resetKey && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current)
      onTokenRef.current(null)
    }
  }, [resetKey])

  if (!config.turnstileSiteKey) {
    return (
      <p className="small muted" data-testid="turnstile">
        Security check is not configured on this deployment.
      </p>
    )
  }
  return (
    <div className="turnstile" data-testid="turnstile">
      <div ref={el} />
      {failed && (
        <p className="error small" role="alert">
          The security check could not load. Check your connection or disable content blockers, then reload.
        </p>
      )}
    </div>
  )
}
