import { AREAS } from '../data/areas'
import { SERVICES } from '../data/services'
import { listAreas, listServices } from './api'
import type { AreaRef, ServiceRef } from './types'
import { useAsync } from './useAsync'

let cache: Promise<{ areas: AreaRef[]; services: ServiceRef[] }> | null = null

/** Clear cached areas/services (after an admin edits them). */
export function invalidateReferenceData() {
  cache = null
}

function loadReference() {
  cache ??= Promise.all([listAreas(), listServices()])
    .then(([areas, services]) => ({ areas, services }))
    .catch((err) => {
      cache = null
      throw err
    })
  return cache
}

/**
 * Areas and services, loaded once per session. Starts with the bundled lists
 * so filters render instantly, then swaps in the database copy.
 */
export function useReferenceData(): { areas: AreaRef[]; services: ServiceRef[]; error: string | null } {
  const { data, error } = useAsync(loadReference, [])
  return { areas: data?.areas ?? AREAS, services: data?.services ?? SERVICES, error }
}
