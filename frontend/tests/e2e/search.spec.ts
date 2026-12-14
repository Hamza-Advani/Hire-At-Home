import { expect, test, type Page } from '@playwright/test'
import { trackConsoleErrors } from './helpers'

/** Phones keep the filter panel folded behind a button. */
async function openFilters(page: Page) {
  const toggle = page.getByRole('button', { name: /^Filters/ })
  if (await toggle.isVisible()) await toggle.click()
}

test.describe('search', () => {
  test('shows sample workers with a Sample badge', async ({ page }) => {
    const errors = trackConsoleErrors(page)
    await page.goto('/search')
    const cards = page.getByTestId('worker-card')
    await expect(cards.first()).toBeVisible()
    expect(await cards.count()).toBeGreaterThanOrEqual(10)
    await expect(cards.first().getByText('Sample', { exact: true })).toBeVisible()
    await expect(page.getByTestId('sample-notice')).toContainText('are fictional examples, not real workers')
    expect(errors).toEqual([])
  })

  test('filters by category, zone, availability, rating and experience', async ({ page }) => {
    await page.goto('/search')
    await expect(page.getByTestId('worker-card').first()).toBeVisible()
    const total = await page.getByTestId('worker-card').count()
    await openFilters(page)

    await page.getByRole('checkbox', { name: /^Cook/ }).check()
    await expect(page).toHaveURL(/category=cook/)
    await expect.poll(() => page.getByTestId('worker-card').count()).toBeLessThan(total)
    const services = await page.getByTestId('worker-service').allTextContents()
    expect(services.length).toBeGreaterThan(0)
    for (const s of services) expect(s).toBe('Cook')

    // The chip removes the filter again.
    await page.getByRole('button', { name: 'Remove filter: Cook' }).click()
    await expect(page).not.toHaveURL(/category=/)
    await page.getByLabel('Zone').selectOption('Korangi')
    await expect(page).toHaveURL(/zone=Korangi/)
    // A worker matches through their main area or an extra service area, so
    // the card (main area only) is not checked; the count must drop.
    await expect.poll(() => page.getByTestId('worker-card').count()).toBeLessThan(total)

    await page.getByLabel('Zone').selectOption('')
    await page.getByLabel('Available now only').check()
    await expect(page.getByText('Not taking bookings')).toHaveCount(0)

    await page.getByRole('radio', { name: '4.5+' }).check()
    await expect(page).toHaveURL(/rating=4.5/)
    await expect(page.getByText('No reviews yet')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Remove filter: 4.5+ stars' })).toBeVisible()

    await page.getByRole('radio', { name: '5+ yrs' }).check()
    await expect(page).toHaveURL(/exp=5/)
    const exp = await page.getByTestId('worker-card').locator('.pill', { hasText: 'exp' }).allTextContents()
    for (const e of exp) expect(Number(e.replace(/[^0-9]/g, ''))).toBeGreaterThanOrEqual(5)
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
    await page.goto('/search?q=nobody-matches-this')
    await expect(page.getByText('No workers match these filters.')).toBeVisible()
    // Nothing is listed, so there is nothing to explain.
    await expect(page.getByTestId('sample-notice')).toHaveCount(0)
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
  await page.getByLabel('What do you need?').fill('cook')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/category=cook/)
  const service = page.getByRole('checkbox', { name: /^Cook/, includeHidden: true })
  await expect(service).toBeChecked()

  await page.getByTestId('worker-card').first().getByRole('heading').getByRole('link').click()
  await expect(page).toHaveURL(/\/workers\//)
  await page.goBack()
  await expect(service).toBeChecked()
})

test('home area picker carries the area into search', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Area', { exact: true }).selectOption({ label: 'Clifton' })
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/area=6/)
  await expect(page.getByRole('combobox', { name: 'Area', exact: true, includeHidden: true })).toHaveValue('6')
})

test('sorting by lowest price orders the results', async ({ page }) => {
  await page.goto('/search?sort=price')
  await expect(page.getByLabel('Sort by')).toHaveValue('price')
  const prices = await page.getByTestId('worker-card').locator('.pill', { hasText: '/hour' }).allTextContents()
  const nums = prices.map((p) => Number(p.replace(/[^0-9]/g, '')))
  expect(nums.length).toBeGreaterThan(1)
  expect([...nums].sort((a, b) => a - b)).toEqual(nums)
})

test('heading reads like the prototype: "N maids in <area>"', async ({ page }) => {
  await page.goto('/search?category=maid')
  await expect(page.getByTestId('results-count')).toHaveText(/^[0-9]+ maids? found$/)
  await page.goto('/search?category=cook&zone=Karachi%20South')
  await expect(page.getByTestId('results-count')).toHaveText(/^[0-9]+ cooks? in Karachi South$/)
})

test('cards show working days and no phone numbers', async ({ page }) => {
  await page.goto('/search')
  const card = page.getByTestId('worker-card').first()
  await expect(card.getByRole('img', { name: /^Works / })).toBeVisible()
  const text = await page.locator('main').innerText()
  expect(text).not.toMatch(/03[0-9]{2}-?[0-9]{7}/)
})

test('signed-out visitors are asked to sign in when saving a favourite', async ({ page }) => {
  await page.goto('/search')
  await page.getByRole('button', { name: /^Save .* to favourites$/ }).first().click()
  await expect(page).toHaveURL(/\/signin$/)
})

test('Monday and Weekends availability filters', async ({ page }) => {
  await page.goto('/search?days=weekends')
  await expect(page.getByTestId('worker-card').first()).toBeVisible()
  const labels = await page.getByTestId('worker-card').getByRole('img', { name: /^Works / }).evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label') ?? ''),
  )
  for (const l of labels) expect(l).toMatch(/Saturday|Sunday/)
})
