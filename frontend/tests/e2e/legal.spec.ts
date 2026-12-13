import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

for (const [path, heading] of [
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms of use'],
] as const) {
  test(`${path} renders the draft`, async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expect(page.getByText('Draft, owner to review')).toBeVisible()
    await expect(page).toHaveTitle(new RegExp(heading))
    expect(errors).toEqual([])
  })
}

test('footer links to privacy and terms', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
})

test('robots.txt and sitemap.xml are served', async ({ request }) => {
  const robots = await request.get('/robots.txt')
  expect(robots.ok()).toBe(true)
  expect(await robots.text()).toContain('Sitemap: https://hire-at-home.vercel.app/sitemap.xml')
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.ok()).toBe(true)
  expect(await sitemap.text()).toContain('<loc>https://hire-at-home.vercel.app/search</loc>')
})
