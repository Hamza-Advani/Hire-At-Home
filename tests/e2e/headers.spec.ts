import { expect, test } from '@playwright/test'

// Security headers come from vercel.json, so they exist only on Vercel deployments.
test('security headers are set on Vercel', async ({ request, baseURL }) => {
  test.skip(!baseURL?.includes('vercel.app'), 'Only runs against a Vercel deployment')
  const res = await request.get('/search')
  expect(res.status()).toBe(200)
  const h = res.headers()
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(h['content-security-policy']).toContain('https://challenges.cloudflare.com')
  expect(h['x-frame-options']).toBe('DENY')
  expect(h['strict-transport-security']).toMatch(/max-age=\d+/)
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(h['permissions-policy']).toContain('camera=()')
})
