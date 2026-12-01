import rally from '../content/rally.json'
import { expect, test } from './fixtures'

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]

const card = rally.hero.card

for (const viewport of VIEWPORTS) {
  test.describe(`hero card at ${viewport.width}px`, () => {
    test.use({ viewport })

    test.describe('America/Denver', () => {
      test.use({ timezoneId: 'America/Denver' })

      test('shows the Near you card', async ({ page }) => {
        await page.goto('/')
        const hero = page.locator('section.hero')
        await expect(hero.getByText(card.nearYouBadge, { exact: true })).toBeVisible()
        await expect(hero.getByText(card.byTimeZone['America/Denver'].name)).toBeVisible()
        await expect(hero.getByText(card.byTimeZone['America/Denver'].line)).toBeVisible()
      })
    })

    test.describe('Europe/London', () => {
      test.use({ timezoneId: 'Europe/London' })

      test('keeps the default card', async ({ page }) => {
        await page.goto('/')
        const hero = page.locator('section.hero')
        await expect(hero.getByText(card.default.badge, { exact: true })).toBeVisible()
        await expect(hero.getByText(card.default.name)).toBeVisible()
        await expect(hero.getByText(card.nearYouBadge, { exact: true })).toHaveCount(0)
      })
    })

    test.describe('JavaScript disabled', () => {
      test.use({ javaScriptEnabled: false, timezoneId: 'America/Denver' })

      test('shows the default card', async ({ page }) => {
        await page.goto('/')
        const hero = page.locator('section.hero')
        await expect(hero.getByText(card.default.badge, { exact: true })).toBeVisible()
        await expect(hero.getByText(card.default.name)).toBeVisible()
        await expect(hero.getByText(card.default.line)).toBeVisible()
      })
    })
  })
}
