import { describe, expect, it } from 'vitest'
import { slugify } from '../../src/lib/admin'

describe('slugify', () => {
  it('makes URL-safe service slugs', () => {
    expect(slugify('Ghar ka kaam')).toBe('ghar-ka-kaam')
    expect(slugify('  Dukan / Office  ')).toBe('dukan-office')
    expect(slugify('Café & Bakery!')).toBe('cafe-bakery')
    expect(slugify('!!!')).toBe('')
    expect(slugify('a'.repeat(60))).toHaveLength(40)
  })
})
