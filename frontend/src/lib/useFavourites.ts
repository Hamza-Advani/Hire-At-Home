import { useEffect, useState } from 'react'
import { listFavouriteIds, setFavourite } from './account'
import { useAuth } from './auth'
import { friendlyError } from './errors'

export interface Favourites {
  /** Households only: workers and admins cannot save favourites (RLS agrees). */
  enabled: boolean
  signedIn: boolean
  has: (workerId: string) => boolean
  toggle: (workerId: string) => Promise<void>
  error: string | null
}

/**
 * The signed-in household's saved workers. Changes are optimistic and roll
 * back if the database refuses. RLS (favourites_own) limits rows to the
 * household's own.
 */
export function useFavourites(): Favourites {
  const { session, profile } = useAuth()
  const enabled = profile?.role === 'employer'
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    listFavouriteIds()
      .then((s) => !cancelled && setIds(s))
      .catch((e) => !cancelled && setError(friendlyError(e)))
    return () => {
      cancelled = true
    }
  }, [enabled])

  async function toggle(workerId: string) {
    if (!enabled || !profile) return
    const on = !ids.has(workerId)
    const flip = (want: boolean) =>
      setIds((prev) => {
        const next = new Set(prev)
        if (want) next.add(workerId)
        else next.delete(workerId)
        return next
      })
    flip(on)
    setError(null)
    try {
      await setFavourite(profile.id, workerId, on)
    } catch (e) {
      flip(!on)
      setError(friendlyError(e))
    }
  }

  return { enabled, signedIn: !!session, has: (id) => enabled && ids.has(id), toggle, error }
}
