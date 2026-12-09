import { useEffect, useState } from 'react'
import { friendlyError } from './errors'
import { captureError } from './monitoring'

export interface AsyncState<T> {
  data: T | undefined
  error: string | null
  loading: boolean
  reload: () => void
}

interface Result<T> {
  key: string
  data?: T
  error: string | null
}

/**
 * Run an async loader whenever `deps` change, with loading/error state and
 * Sentry reporting. `deps` must be JSON-serialisable (ids, filters, flags).
 * Loading is derived (the last result belongs to an older key), so the effect
 * never sets state synchronously.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<Result<T> | null>(null)
  const key = `${JSON.stringify(deps)}#${nonce}`

  useEffect(() => {
    let cancelled = false
    loader().then(
      (data) => {
        if (!cancelled) setResult({ key, data, error: null })
      },
      (err: unknown) => {
        if (cancelled) return
        captureError(err)
        setResult({ key, error: friendlyError(err) })
      },
    )
    return () => {
      cancelled = true
    }
    // The key captures every dependency (deps + reload counter).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current = result?.key === key
  return {
    data: result?.data,
    error: current ? result.error : null,
    loading: !current,
    reload: () => setNonce((n) => n + 1),
  }
}
