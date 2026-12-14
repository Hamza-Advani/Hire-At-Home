import { describe, expect, it } from 'vitest'
import { initials, shortName, STATUS_TEXT } from '../../src/lib/display'

describe('display helpers', () => {
  it('makes initials from first and last names, ignoring the sample label', () => {
    expect(initials('Rubina Bano (Sample)')).toBe('RB')
    // Regression: an earlier copy split on the letter "s" instead of spaces.
    expect(initials('Saima Shahzad')).toBe('SS')
    expect(initials('Asif')).toBe('A')
    expect(initials('  ')).toBe('?')
  })

  it('shortens names the way the prototype shows reviewers', () => {
    expect(shortName('Sana Ahmed (Sample)')).toBe('Sana A.')
    expect(shortName('Muhammad Asif Khan')).toBe('Muhammad K.')
    expect(shortName('Asif')).toBe('Asif')
  })

  it('uses the prototype status words', () => {
    expect(STATUS_TEXT.requested).toBe('Pending')
    expect(STATUS_TEXT.reviewed).toBe('Reviewed')
  })
})
