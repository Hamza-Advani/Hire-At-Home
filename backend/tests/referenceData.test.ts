import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AREAS, ZONES } from '../../frontend/src/data/areas'
import { SERVICES } from '../../frontend/src/data/services'

const migrationsDir = join(process.cwd(), 'supabase', 'migrations')
const refFile = readdirSync(migrationsDir).find((f) => f.endsWith('_reference_data.sql'))!
const sql = readFileSync(join(migrationsDir, refFile), 'utf8')
// Categories were renamed and extended in the prototype data-model migration.
const categoriesSql = readFileSync(join(migrationsDir, '20261214000100_prototype_data_model.sql'), 'utf8')

describe('reference data stays in sync with the SQL seed', () => {
  it('every area in src/data/areas.ts is seeded with the same zone', () => {
    for (const a of AREAS) {
      const quoted = `'${a.name.replace(/'/g, "''")}', '${a.zone}'`
      expect(sql, a.name).toContain(quoted)
    }
  })

  it('every category is seeded with the same id, name, slug and icon', () => {
    for (const s of SERVICES) {
      // e.g. (7,  'Gardener',      'gardener',      'Lawns, ...',      'leaf', 7)
      const row = new RegExp(`\\(${s.id},\\s+'${s.name}',\\s+'${s.slug}',\\s+'[^']+',\\s+'${s.iconKey}',\\s+${s.sortOrder}\\)`)
      expect(categoriesSql, s.name).toMatch(row)
    }
  })

  it('has unique area ids and names, all in known zones', () => {
    expect(new Set(AREAS.map((a) => a.id)).size).toBe(AREAS.length)
    expect(new Set(AREAS.map((a) => a.name)).size).toBe(AREAS.length)
    for (const a of AREAS) expect(ZONES).toContain(a.zone)
  })

  it('does not include unconfirmed places', () => {
    for (const name of ['Tempis', 'Jabar', 'Potential Akai Restaurant']) {
      expect(AREAS.some((a) => a.name === name)).toBe(false)
      expect(sql).not.toContain(`('${name}'`)
    }
  })

  it('keeps every coordinate inside Karachi', () => {
    for (const a of AREAS) {
      expect(a.lat).toBeGreaterThan(24.7)
      expect(a.lat).toBeLessThan(25.3)
      expect(a.lng).toBeGreaterThan(66.6)
      expect(a.lng).toBeLessThan(67.6)
    }
  })
})
