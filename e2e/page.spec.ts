import rally from '../content/rally.json'
import { expect, test } from './fixtures'

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
]

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('page loads', async ({ page }, testInfo) => {
      const response = await page.goto('/')
      expect(response?.status()).toBe(200)

      await expect(page).toHaveTitle(rally.site.title)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        'content',
        rally.site.description,
      )

      // Header, hero and the six content sections, then the footer.
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('navigation', { name: rally.header.navLabel })).toBeAttached()
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toContainText(rally.hero.headline)
      for (const heading of [
        rally.live.heading,
        rally.finder.heading,
        rally.how.heading,
        rally.waitlist.heading,
        rally.faq.heading,
      ]) {
        await expect(page.getByRole('heading', { level: 2, name: heading })).toBeVisible()
      }
      await expect(page.getByRole('contentinfo')).toBeVisible()

      for (const id of ['live', 'courts', 'how', 'waitlist', 'faq']) {
        await expect(page.locator(`#${id}`)).toHaveCount(1)
      }
      await expect(page.locator('#faq details')).toHaveCount(5)

      // Every in-page link in the header and hero lands on an existing id.
      const hrefs = await page
        .locator('header a[href^="#"], section.hero a[href^="#"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
      expect(hrefs.length).toBeGreaterThan(0)
      for (const href of hrefs) {
        await expect(page.locator(href)).toHaveCount(1)
      }

      // One screenshot per comp region for the visual check.
      const regions = {
        'header-hero': page.locator('header, section.hero').first(),
        hero: page.locator('section.hero'),
        how: page.locator('#how'),
        faq: page.locator('#faq'),
        footer: page.getByRole('contentinfo'),
      }
      for (const [name, region] of Object.entries(regions)) {
        await region.scrollIntoViewIfNeeded()
        await testInfo.attach(`${viewport.name}-${name}.png`, {
          body: await region.screenshot(),
          contentType: 'image/png',
        })
      }
    })
  })
}
