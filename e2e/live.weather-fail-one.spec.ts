import { expect, test } from './fixtures'

// weather-fail-one (comp 06): only Hoboken's weather fails.

test('only Hoboken shows the unavailable message, in a card as tall as its siblings', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const live = page.locator('#live')
  const cards = live.getByRole('article')
  await expect(cards).toHaveCount(3)

  await expect(cards.nth(0)).toContainText('Highlands Ranch, CO')
  await expect(cards.nth(0)).toContainText('Next open: Northridge Park, 6:00 pm')
  await expect(cards.nth(1)).toContainText('Santa Monica, CA')
  await expect(cards.nth(1)).toContainText('Next open: Ocean Park, 5:00 pm')
  for (const i of [0, 1]) {
    await expect(cards.nth(i)).not.toContainText('Conditions unavailable')
  }

  const hoboken = cards.nth(2)
  await expect(hoboken.getByRole('heading', { level: 3 })).toHaveText('Hoboken, NJ')
  await expect(hoboken.getByText('7:40 pm local time', { exact: true })).toBeVisible()
  await expect(hoboken.getByText('Conditions unavailable for Hoboken right now.', { exact: true })).toBeVisible()
  await expect(hoboken.getByText('Courts are still bookable.', { exact: true })).toBeVisible()
  await expect(hoboken).not.toContainText('Temp')

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const heights = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)))
    expect(heights[2]).toBe(heights[0])
    expect(heights[2]).toBe(heights[1])
  }
})
