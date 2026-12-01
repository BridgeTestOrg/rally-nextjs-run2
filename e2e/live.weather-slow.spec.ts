import { expect, test } from './fixtures'

// weather-slow: /points answers at once and forecastHourly is delayed 2 s, so
// the cards resolve inside the 3 s budget. This file holds exactly one test:
// its one navigation is the project's only cold load (later loads would hit
// the cached success and never show the skeleton).

declare global {
  interface Window {
    __cls: number
  }
}

test('the page renders first, the skeleton is announced, and the swap shifts < 0.1', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    window.__cls = 0
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) window.__cls += entry.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })

  await page.goto('/#live', { waitUntil: 'commit' })
  const live = page.locator('#live')
  const busy = live.locator('[aria-busy="true"]')

  // While loading: the sections below are already there.
  await expect(busy).toBeAttached()
  await expect(live.locator('[aria-live="polite"]')).toContainText('Loading live conditions…')
  await expect(page.locator('#faq-heading')).toBeVisible()
  await expect(page.locator('#waitlist-heading')).toBeVisible()

  // The shimmer runs at 1.4 s and stops under reduced motion.
  const shimmer = busy.locator('[data-shimmer]').first()
  expect(await shimmer.evaluate((el) => getComputedStyle(el).animationDuration)).toBe('1.4s')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await shimmer.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  expect(await busy.count()).toBe(1)

  // Then the comp 04 cards.
  await expect(live.locator('[aria-busy="false"]')).toBeVisible({ timeout: 10_000 })
  await expect(busy).toHaveCount(0)
  const cards = live.getByRole('article')
  await expect(cards).toHaveCount(3)
  await expect(cards.nth(0)).toContainText('Highlands Ranch, CO')
  await expect(cards.nth(0)).toContainText('Breezy')
  await expect(cards.nth(0)).toContainText('41°')
  await expect(cards.nth(0)).toContainText('Next open: Northridge Park, 6:00 pm')
  await expect(cards.nth(1)).toContainText('Santa Monica, CA')
  await expect(cards.nth(1)).toContainText('Playable')
  await expect(cards.nth(1)).toContainText('66°')
  await expect(cards.nth(1)).toContainText('Next open: Ocean Park, 5:00 pm')
  await expect(cards.nth(2)).toContainText('Hoboken, NJ')
  await expect(cards.nth(2)).toContainText('Not today')
  await expect(cards.nth(2)).toContainText('47°')
  await expect(cards.nth(2)).toContainText('Next open: Pier A Park, 8:30 pm')
  await expect(live.getByText('National Weather Service · updated just now', { exact: true })).toBeVisible()

  // Let the observer deliver the swap's entries, then check the total.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 100))))
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1)
})
