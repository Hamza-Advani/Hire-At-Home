import { ZONES, type Zone } from '../data/areas'
import type { AreaRef } from './types'

export function isZone(value: string | null | undefined): value is Zone {
  return !!value && (ZONES as readonly string[]).includes(value)
}

export function areasInZone(areas: readonly AreaRef[], zone: Zone | '' | null | undefined): AreaRef[] {
  const list = zone ? areas.filter((a) => a.zone === zone) : [...areas]
  return list.sort((a, b) => a.name.localeCompare(b.name))
}

export function findArea(areas: readonly AreaRef[], id: number | null | undefined): AreaRef | undefined {
  return id == null ? undefined : areas.find((a) => a.id === id)
}

export function zoneOfArea(areas: readonly AreaRef[], id: number | null | undefined): Zone | undefined {
  return findArea(areas, id)?.zone
}

/** Areas grouped by zone in the canonical zone order, each group sorted by name. */
export function groupAreasByZone(areas: readonly AreaRef[]): Array<{ zone: Zone; areas: AreaRef[] }> {
  return ZONES.map((zone) => ({ zone, areas: areasInZone(areas, zone) })).filter((g) => g.areas.length > 0)
}

/** "Clifton, Karachi South" style label. */
export function areaLabel(areas: readonly AreaRef[], id: number | null | undefined): string {
  const a = findArea(areas, id)
  return a ? `${a.name}, ${a.zone}` : 'Karachi'
}
