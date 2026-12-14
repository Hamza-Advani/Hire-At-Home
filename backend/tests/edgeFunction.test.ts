import { afterEach, describe, expect, it, vi } from 'vitest'
import { verifyTurnstile } from '../supabase/functions/_shared/turnstile.ts'
import * as v from '../supabase/functions/_shared/validate.ts'

afterEach(() => vi.unstubAllGlobals())

describe('turnstile-verify: token verification', () => {
  it('fails closed when the secret is missing', async () => {
    const r = await verifyTurnstile('token', null, '')
    expect(r.success).toBe(false)
    expect(r.errorCodes).toContain('missing-input-secret')
  })

  it('rejects a missing token without calling Cloudflare', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const r = await verifyTurnstile(undefined, null, 'secret')
    expect(r.success).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts a token Cloudflare confirms', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const r = await verifyTurnstile('good-token', '1.2.3.4', 'secret')
    expect(r.success).toBe(true)
    const body = fetchMock.mock.calls[0][1].body as FormData
    expect(body.get('response')).toBe('good-token')
    expect(body.get('remoteip')).toBe('1.2.3.4')
  })

  it('rejects a token Cloudflare marks invalid', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] })),
      ),
    )
    const r = await verifyTurnstile('bad', null, 'secret')
    expect(r).toEqual({ success: false, errorCodes: ['invalid-input-response'] })
  })

  it('fails closed when Cloudflare is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    const r = await verifyTurnstile('token', null, 'secret')
    expect(r.success).toBe(false)
  })
})

describe('turnstile-verify: request validation', () => {
  it('normalises and validates email', () => {
    expect(v.email('  Someone@Example.COM ')).toBe('someone@example.com')
    expect(() => v.email('not-an-email')).toThrow(v.ValidationError)
  })

  it('enforces string lengths', () => {
    expect(() => v.str('ab', 'Subject', 3, 120)).toThrow(/at least 3/)
    expect(() => v.str('x'.repeat(121), 'Subject', 3, 120)).toThrow(/120 characters/)
    expect(v.optionalStr('', 'Notes', 500)).toBeNull()
  })

  it('validates ids, integers, dates and enums', () => {
    expect(() => v.uuid('123', 'Worker')).toThrow()
    expect(v.uuid('00000000-0000-4000-8000-000000000001', 'Worker')).toBeTruthy()
    expect(v.int('5', 'Rating', 1, 5)).toBe(5)
    expect(() => v.int(6, 'Rating', 1, 5)).toThrow()
    expect(() => v.int(2.5, 'Rating', 1, 5)).toThrow()
    expect(() => v.isoDate('tomorrow', 'Date')).toThrow()
    expect(v.oneOf('worker', 'Role', ['employer', 'worker'] as const)).toBe('worker')
    expect(() => v.oneOf('admin', 'Role', ['employer', 'worker'] as const)).toThrow()
  })
})

describe('prototype fields', () => {
  it('accepts known review tags, removes duplicates, rejects others', () => {
    expect(v.tags(undefined)).toEqual([])
    expect(v.tags(['Punctual', 'Punctual', 'Careful'])).toEqual(['Punctual', 'Careful'])
    expect(() => v.tags(['Punctual', 'Careful', 'Friendly', 'Clean work', 'On time'])).toThrow(/Tags are invalid/)
    expect(() => v.tags(['<script>'])).toThrow(/Tag is invalid/)
    expect(() => v.tags('Punctual')).toThrow(/Tags are invalid/)
  })

  it('defaults the duration to four hours and keeps it between 1 and 12', () => {
    expect(v.durationHours(undefined)).toBe(4)
    expect(v.durationHours(6)).toBe(6)
    expect(() => v.durationHours(0)).toThrow(/Duration is invalid/)
    expect(() => v.durationHours(13)).toThrow(/Duration is invalid/)
  })
})
