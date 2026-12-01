import { expect, test } from './fixtures'

// weather-fail-all (comp 07): every city's weather fails.

test('one short notice, no city cards, a zero-minute stamp, and the page still renders', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const live = page.locator('#live')
  await expect(live.locator('[aria-busy="false"]')).toBeVisible()

  const notice = live.locator('[data-live-notice]')
  await expect(notice).toHaveCount(1)
  await expect(notice.locator('img')).toHaveAttribute('alt', '')
  const title = notice.getByText('Live conditions are unavailable right now.', { exact: true })
  await expect(title).toBeVisible()
  expect(Number(await title.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700)
  await expect(
    notice.getByText("Courts are still bookable. Check the sky before you go. We'll try again in a minute.", {
      exact: true,
    }),
  ).toBeVisible()
  const box = await notice.boundingBox()
  expect(box?.height).toBeLessThan(160)

  await expect(live.getByRole('article')).toHaveCount(0)
  await expect(live.getByText('National Weather Service · last checked 0 min ago', { exact: true })).toBeVisible()

  await expect(page.locator('#faq-heading')).toBeVisible()
  await expect(page.locator('#waitlist-heading')).toBeVisible()
  await expect(page.locator('#courts')).toBeAttached()
})
