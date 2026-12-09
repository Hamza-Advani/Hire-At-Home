import { expect, test } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

test.describe('search', () => {
  test('shows sample workers with a Sample badge', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/search')
    const cards = page.getByTestId('worker-card')
    await expect(cards.first()).toBeVisible()
    expect(await cards.count()).toBeGreaterThanOrEqual(10)
    await expect(cards.first().getByText('Sample', { exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('filters by service, zone, availability and rating', async ({ page }) => {
    await page.goto('/search')
    await expect(page.getByTestId('worker-card').first()).toBeVisible()
    const total = await page.getByTestId('worker-card').count()

    await page.getByLabel('Service').selectOption({ label: 'Cook' })
    await expect(page).toHaveURL(/service=cook/)
    await expect.poll(() => page.getByTestId('worker-card').count()).toBeLessThan(total)
    const services = await page.getByTestId('worker-service').allTextContents()
    expect(services.length).toBeGreaterThan(0)
    for (const s of services) expect(s).toBe('Cook')

    await page.getByLabel('Service').selectOption('')
    await page.getByLabel('Zone').selectOption('Korangi')
    await expect(page).toHaveURL(/zone=Korangi/)
    await expect(page.getByTestId('worker-area').first()).toContainText('Korangi')
    for (const area of await page.getByTestId('worker-area').allTextContents()) expect(area).toContain('Korangi')

    await page.getByLabel('Zone').selectOption('')
    await page.getByLabel('Available now only').check()
    await expect(page.getByText('Not taking bookings')).toHaveCount(0)

    await page.getByLabel('Minimum rating').selectOption('4')
    await expect(page).toHaveURL(/rating=4/)
    await expect(page.getByText('No reviews yet')).toHaveCount(0)
  })

  test('area list follows the chosen zone', async ({ page }) => {
    await page.goto('/search?zone=Malir')
    await expect(page.getByLabel('Area').locator('option')).toHaveText([
      'All areas in Malir',
      'Malir',
      'Model Colony',
      'Scheme 33',
    ])
  })

  test('shows an empty state when nothing matches', async ({ page }) => {
    await page.goto('/search?service=nanny&zone=Korangi')
    await expect(page.getByText('No workers match these filters.')).toBeVisible()
  })

  test('map shows on request with OpenStreetMap tiles', async ({ page }) => {
    await page.goto('/search')
    const toggle = page.getByRole('button', { name: /map/i })
    if ((await toggle.textContent()) === 'Show map') await toggle.click()
    await expect(page.getByTestId('worker-map')).toBeVisible()
    await expect(page.locator('.leaflet-interactive').first()).toBeVisible()
  })
})

test('quick search from home and the back button both drive the filters', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('I need').selectOption({ label: 'Driver' })
  await page.getByLabel('In', { exact: true }).selectOption('Korangi')
  await page.getByRole('button', { name: 'Search workers' }).click()
  await expect(page).toHaveURL(/service=driver/)
  await expect(page.getByRole('combobox', { name: 'Service', exact: true })).toHaveValue('driver')
  await expect(page.getByRole('combobox', { name: 'Zone', exact: true })).toHaveValue('Korangi')

  await page.getByTestId('worker-card').first().getByRole('link').click()
  await expect(page).toHaveURL(/\/workers\//)
  await page.goBack()
  await expect(page.getByRole('combobox', { name: 'Zone', exact: true })).toHaveValue('Korangi')
})
