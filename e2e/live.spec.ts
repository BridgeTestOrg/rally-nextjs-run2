import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

// default project (ok scenario, comp 04) at RALLY_NOW=2026-11-17T17:40:00-07:00.

const COMP_04 = [
  ['Highlands Ranch, CO', '5:40 pm local time', 'Breezy', '41°', '14 mph', '10%', 'Next open: Northridge Park, 6:00 pm'],
  ['Santa Monica, CA', '4:40 pm local time', 'Playable', '66°', '8 mph', '0%', 'Next open: Ocean Park, 5:00 pm'],
  ['Hoboken, NJ', '7:40 pm local time', 'Not today', '47°', '9 mph', '70%', 'Next open: Pier A Park, 8:30 pm'],
]

async function expectComp04(page: Page) {
  const live = page.locator('#live')
  await expect(live.locator('[aria-busy="false"]')).toBeVisible()
  const cards = live.getByRole('article')
  await expect(cards).toHaveCount(3)
  for (const [i, values] of COMP_04.entries()) {
    const card = cards.nth(i)
    await expect(card.getByRole('heading', { level: 3 })).toHaveText(values[0])
    for (const value of values.slice(1)) {
      await expect(card.getByText(value, { exact: true })).toBeVisible()
    }
  }
  await expect(live.getByText('National Weather Service · updated just now', { exact: true })).toBeVisible()
}

for (const width of [1280, 390]) {
  test(`three comp 04 cards in CO, CA, NJ order at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expectComp04(page)
  })
}

test('cards sit side by side at 1280px and stack at 1024px and below', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const cards = page.locator('#live').getByRole('article')
  await expect(cards).toHaveCount(3)
  const wide = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
  expect(new Set(wide.map((box) => Math.round(box.top))).size).toBe(1)
  expect(wide[0].x).toBeLessThan(wide[1].x)
  expect(wide[1].x).toBeLessThan(wide[2].x)
  expect(new Set(wide.map((box) => Math.round(box.height))).size).toBe(1)

  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const stacked = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(new Set(stacked.map((box) => Math.round(box.x))).size).toBe(1)
    expect(stacked[0].bottom).toBeLessThanOrEqual(stacked[1].top)
    expect(stacked[1].bottom).toBeLessThanOrEqual(stacked[2].top)
  }
})

test('the live section sits after the hero and before the finder', async ({ page }) => {
  await page.goto('/')
  const order = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main > *')).map((el) => el.id || el.tagName.toLowerCase()),
  )
  const live = order.indexOf('live')
  expect(live).toBeGreaterThan(0)
  expect(order[live + 1]).toBe('courts')
})
