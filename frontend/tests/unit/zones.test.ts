import { describe, expect, it } from 'vitest'
import { AREAS, ZONES } from '../../src/data/areas'
import { areaLabel, areasInZone, findArea, groupAreasByZone, isZone, zoneOfArea } from '../../src/lib/zones'

describe('zone and area helpers', () => {
  it('recognises the six Karachi zones only', () => {
    for (const z of ZONES) expect(isZone(z)).toBe(true)
    expect(isZone('Lahore')).toBe(false)
    expect(isZone('')).toBe(false)
    expect(isZone(null)).toBe(false)
  })

  it('lists areas in a zone, sorted by name', () => {
    const korangi = areasInZone(AREAS, 'Korangi').map((a) => a.name)
    expect(korangi).toEqual(['Korangi', 'Landhi', 'Shah Faisal Colony'])
    expect(areasInZone(AREAS, '')).toHaveLength(AREAS.length)
  })

  it('finds areas and their zones', () => {
    const clifton = AREAS.find((a) => a.name === 'Clifton')!
    expect(findArea(AREAS, clifton.id)?.name).toBe('Clifton')
    expect(zoneOfArea(AREAS, clifton.id)).toBe('Karachi South')
    expect(findArea(AREAS, null)).toBeUndefined()
    expect(findArea(AREAS, 9999)).toBeUndefined()
  })

  it('groups every area under exactly one zone', () => {
    const groups = groupAreasByZone(AREAS)
    expect(groups.map((g) => g.zone)).toEqual([...ZONES])
    expect(groups.reduce((n, g) => n + g.areas.length, 0)).toBe(AREAS.length)
  })

  it('labels areas with their zone, falling back to Karachi', () => {
    const saddar = AREAS.find((a) => a.name === 'Saddar')!
    expect(areaLabel(AREAS, saddar.id)).toBe('Saddar, Karachi South')
    expect(areaLabel(AREAS, null)).toBe('Karachi')
  })
})
