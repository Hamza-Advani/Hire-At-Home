import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DRAFT_NOTICE, PRIVACY, TERMS, toMarkdown } from '../../src/data/legal'

describe('legal drafts', () => {
  it('PRIVACY.md and TERMS.md match the pages (run `node scripts/legal-md.ts`)', () => {
    expect(readFileSync('../docs/PRIVACY.md', 'utf8')).toBe(toMarkdown(PRIVACY))
    expect(readFileSync('../docs/TERMS.md', 'utf8')).toBe(toMarkdown(TERMS))
  })
  it('are marked as drafts for the owner to review', () => {
    expect(DRAFT_NOTICE).toMatch(/^Draft, owner to review/)
    expect(toMarkdown(TERMS)).toContain(DRAFT_NOTICE)
  })
  it('state the phone privacy rule and the Karachi scope', () => {
    expect(JSON.stringify(PRIVACY)).toMatch(/only to an employer whose booking that worker has accepted/)
    expect(TERMS.intro).toMatch(/Karachi/)
  })
})
