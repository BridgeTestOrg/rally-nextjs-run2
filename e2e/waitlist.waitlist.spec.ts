import type { Page, Route } from '@playwright/test'
import rally from '../content/rally.json'
import { openDb } from '../lib/db'
import { WAITLIST_E2E_DB_PATH } from '../playwright.config'
import { expect, test } from './fixtures'

const w = rally.waitlist

function withDb<T>(fn: (db: ReturnType<typeof openDb>) => T): T {
  const db = openDb(WAITLIST_E2E_DB_PATH)
  try {
    return fn(db)
  } finally {
    db.close()
  }
}

function rowCount(email: string): number {
  return withDb(
    (db) =>
      (db.prepare('SELECT COUNT(*) AS n FROM waitlist WHERE email = ?').get(email) as { n: number }).n,
  )
}

test.beforeEach(() => {
  withDb((db) => {
    db.exec('BEGIN IMMEDIATE')
    db.exec('DELETE FROM waitlist')
    db.exec('COMMIT')
  })
})

const section = (page: Page) => page.locator('#waitlist')
const emailInput = (page: Page) => section(page).getByLabel(w.fields.email)
const submit = (page: Page) => section(page).locator('button[type="submit"]')
const emailError = (page: Page) => page.locator('#waitlist-email-error')

async function fill(page: Page, email: string, city = 'highlands-ranch', level = w.levels.mid) {
  await emailInput(page).fill(email)
  await section(page).getByLabel(w.fields.city).selectOption(city)
  await section(page).locator('fieldset label', { hasText: level }).click()
}

async function snap(page: Page, name: string) {
  await section(page).scrollIntoViewIfNeeded()
  await test.info().attach(name, { body: await section(page).screenshot(), contentType: 'image/png' })
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test(`comp screenshots and control sizes at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/')
    await snap(page, `${viewport.name}-13-waitlist.png`)

    const boxes = [
      emailInput(page),
      section(page).getByLabel(w.fields.city),
      ...Object.values(w.levels).map((label) => section(page).locator('fieldset label', { hasText: label })),
      submit(page),
    ]
    for (const control of boxes) {
      const box = await control.boundingBox()
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
    }
    expect((await submit(page).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48)

    const email = `shot-${viewport.name}@example.com`
    await fill(page, 'sam@')
    await submit(page).click()
    await expect(emailError(page)).toBeVisible()
    await snap(page, `${viewport.name}-14-waitlist-error.png`)

    await fill(page, email)
    await submit(page).click()
    await expect(section(page).getByText(w.success.badge)).toBeVisible()
    await snap(page, `${viewport.name}-17-waitlist-success.png`)

    await page.reload()
    await fill(page, email)
    await submit(page).click()
    await expect(section(page).getByText(w.duplicate.title)).toBeVisible()
    await snap(page, `${viewport.name}-16-waitlist-already-on-list.png`)
  })
}

test('a bad email shows the error under the field and keeps the input', async ({ page }) => {
  await page.goto('/')
  await fill(page, 'sam@')
  await submit(page).click()

  const error = emailError(page)
  await expect(error).toBeVisible()
  const input = emailInput(page)
  await expect(input).toHaveValue('sam@')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  const describedBy = await input.getAttribute('aria-describedby')
  expect(describedBy).toBeTruthy()
  await expect(page.locator(`#${describedBy}`)).toHaveText(w.errors.email)
  await expect(section(page).getByRole('status')).toContainText(w.errors.email)
  expect(rowCount('sam@')).toBe(0)
})

test('success shows the place for the city, then a duplicate shows the join date', async ({ page }) => {
  await page.goto('/')
  await fill(page, 'Pat@Example.com')
  await submit(page).click()

  await expect(section(page).getByRole('heading', { name: "You're #1 for Highlands Ranch, CO." })).toBeVisible()
  await expect(section(page).getByText('Pat@Example.com')).toBeVisible()
  await expect(section(page).getByRole('link', { name: w.success.cta })).toHaveAttribute('href', '#courts')

  await page.reload()
  await fill(page, ' pat@example.com ', 'hoboken', w.levels.pro)
  await submit(page).click()
  await expect(section(page).getByRole('heading', { name: w.duplicate.title })).toBeVisible()
  await expect(section(page).getByText(/joined the Highlands Ranch, CO list on 17 Nov/)).toBeVisible()

  const row = withDb((db) => db.prepare('SELECT city, level, created_at FROM waitlist').all())
  expect(row).toEqual([{ city: 'highlands-ranch', level: 'mid', created_at: '2026-11-18T00:40:00.000Z' }])
})

test('while joining the button is disabled, reads "Joining…", and a second press does nothing', async ({ page }) => {
  await page.goto('/')
  await fill(page, 'hold@example.com')

  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  let posts = 0
  await page.route('**/*', async (route: Route) => {
    if (route.request().method() === 'POST') {
      posts++
      await held
    }
    await route.continue()
  })

  await submit(page).click()
  await expect(submit(page)).toBeDisabled()
  await expect(submit(page)).toHaveText(w.submitting)
  await expect(section(page).getByRole('status')).toHaveText(w.submitting)

  // A second press, and a scripted re-submit, while the first is in flight.
  await submit(page).click({ force: true })
  await section(page).locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit())

  release()
  await expect(section(page).getByRole('heading', { name: "You're #1 for Highlands Ranch, CO." })).toBeVisible()
  expect(posts).toBe(1)
  expect(rowCount('hold@example.com')).toBe(1)
})

test('reduced motion stops the pending spinner', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await fill(page, 'still@example.com')

  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/*', async (route: Route) => {
    if (route.request().method() === 'POST') await held
    await route.continue()
  })

  await submit(page).click()
  const spinner = submit(page).locator('.btn-spinner')
  await expect(spinner).toBeVisible()
  expect(await spinner.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  release()
  await expect(section(page).getByText(w.success.badge)).toBeVisible()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('a native post renders the success panel, and a bad email keeps the input', async ({ page }) => {
    await page.goto('/')
    await emailInput(page).fill('nojs@example.com')
    await section(page).getByLabel(w.fields.city).selectOption('santa-monica')
    await section(page).locator('fieldset label', { hasText: w.levels.pro }).click()
    await Promise.all([page.waitForLoadState('load'), submit(page).click()])
    await expect(section(page).getByRole('heading', { name: "You're #1 for Santa Monica, CA." })).toBeVisible()
    expect(rowCount('nojs@example.com')).toBe(1)

    await page.goto('/')
    await emailInput(page).fill('sam@')
    await Promise.all([page.waitForLoadState('load'), submit(page).click()])
    await expect(emailError(page)).toBeVisible()
    await expect(emailInput(page)).toHaveValue('sam@')
  })
})
