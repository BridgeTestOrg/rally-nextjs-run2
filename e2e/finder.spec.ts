import type { Page } from '@playwright/test'
import rally from '../content/rally.json'
import { expect, test } from './fixtures'

/**
 * Court finder (comps 08–11) against the built app at
 * RALLY_NOW=2026-11-17T17:40:00-07:00 (a Tuesday).
 */

const f = rally.finder

const finder = (page: Page) => page.locator('#courts')
const body = (page: Page) => page.locator('[data-finder-body]')
const live = (page: Page) => body(page).locator('[aria-live="polite"]')
const rows = (page: Page) => body(page).locator('li[data-court-id]')
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole('heading', { name, exact: true }) })
const segment = (page: Page, group: string, label: string) =>
  body(page).getByRole('group', { name: group }).locator('label').filter({ hasText: new RegExp(`^${label}$`) })
const radio = (page: Page, group: string, label: string) =>
  body(page).getByRole('group', { name: group }).getByRole('radio', { name: label, exact: true })
const checkbox = (page: Page, label: string) => body(page).getByRole('checkbox', { name: label })

async function names(page: Page): Promise<string[]> {
  return rows(page).locator('h3').allInnerTexts()
}

async function chips(page: Page, name: string): Promise<string[]> {
  return row(page, name).locator('ul li').allInnerTexts()
}

type Expected = { count: string; names: string[] }

const COMP_08: Expected = {
  count: '4 courts open today',
  names: ['Northridge Park', 'Ocean Park', 'Memorial Park', 'Pier A Park', 'Church Square Park'],
}
const COMP_10: Expected = { count: '2 courts open tomorrow', names: ['Northridge Park', 'Redstone Park'] }

async function expectResults(page: Page, expected: Expected) {
  // The body streams in hidden and is swapped in for the skeleton; wait for
  // the swap so later role queries (which skip hidden elements) see it.
  await expect(body(page)).toBeVisible()
  await expect(live(page).locator('p').first()).toHaveText(expected.count)
  await expect.poll(() => names(page)).toEqual(expected.names)
}

test('finder from a URL', async ({ page }) => {
  await page.goto('/?state=CO&day=tomorrow')
  await expectResults(page, COMP_10)
  expect(await chips(page, 'Northridge Park')).toEqual(['7:30 am', '5:00 pm'])
  expect(await chips(page, 'Redstone Park')).toEqual(['8:00 am', '10:30 am', '3:00 pm'])
  await expect(radio(page, f.groups.state, f.states.CO)).toBeChecked()
  await expect(radio(page, f.groups.day, f.days.tomorrow)).toBeChecked()
  await expect(radio(page, f.groups.time, f.times.any)).toBeChecked()
  await expect(live(page)).toContainText(f.localNote)

  // A reload and a fresh context render the same rows server-side.
  await page.reload()
  await expectResults(page, COMP_10)
  const other = await page.context().browser()!.newPage()
  await other.goto(page.url())
  expect(await other.locator('[data-finder-body] li[data-court-id] h3').allInnerTexts()).toEqual(COMP_10.names)
  await other.close()
})

test('default filters match comp 08', async ({ page }) => {
  await page.goto('/')
  await expectResults(page, COMP_08)
  await expect(live(page)).toHaveAttribute('aria-live', 'polite')

  const northridge = row(page, 'Northridge Park')
  await expect(northridge).toContainText('Highlands Ranch, CO · 4 courts · lights · free parking')
  await expect(northridge).toContainText('Open until 10 pm')
  await expect(northridge.locator('[data-variant="open"]')).toHaveText('2 open')
  expect(await chips(page, 'Northridge Park')).toEqual(['6:00 pm', '8:30 pm'])

  const ocean = row(page, 'Ocean Park')
  await expect(ocean).toContainText('Santa Monica, CA · 2 courts · lights')
  await expect(ocean).toContainText('Open until 10 pm')
  await expect(ocean.locator('[data-variant="open"]')).toHaveText('2 open')
  expect(await chips(page, 'Ocean Park')).toEqual(['5:00 pm', '7:30 pm'])

  await expect(row(page, 'Memorial Park').locator('[data-variant="open"]')).toHaveText('1 open')
  expect(await chips(page, 'Memorial Park')).toEqual(['6:00 pm'])

  const pier = row(page, 'Pier A Park')
  await expect(pier).toContainText('Hoboken, NJ · 3 courts · lights')
  await expect(pier.locator('[data-variant="open"]')).toHaveText('1 open')
  expect(await chips(page, 'Pier A Park')).toEqual(['8:30 pm'])

  const church = row(page, 'Church Square Park')
  await expect(church).toHaveAttribute('data-closed', 'true')
  await expect(church).toContainText('Closed now · opens 7 am')
  await expect(church.locator('[data-variant="closed"]')).toHaveText(f.closedBadge)
  expect(await chips(page, 'Church Square Park')).toEqual([])

  await expect(row(page, 'Redstone Park')).toHaveCount(0)
  const clear = body(page).getByRole('link', { name: f.clear })
  await expect(clear).toHaveCount(1)
  await expect(clear).toHaveAttribute('href', '/#courts')
})

test('Saturday shows the Memorial Park closure (comp 09)', async ({ page }) => {
  await page.goto('/?day=sat')
  await expect(live(page).locator('p').first()).toHaveText('5 courts open on Saturday')
  await expect(rows(page)).toHaveCount(6)
  const memorial = row(page, 'Memorial Park')
  await expect(memorial).toHaveAttribute('data-closed', 'true')
  await expect(memorial).toContainText('Closed Saturday for resurfacing')
  await expect(memorial.locator('[data-variant="closed"]')).toHaveText(f.closedBadge)
  expect(await chips(page, 'Memorial Park')).toEqual([])
})

test('no matches shows the empty state (comp 11) and both links clear the filters', async ({ page }) => {
  await page.goto('/?state=NJ&day=today&time=am&lights=1&parking=1')
  await expect(radio(page, f.groups.state, f.states.NJ)).toBeChecked()
  await expect(radio(page, f.groups.day, f.days.today)).toBeChecked()
  await expect(radio(page, f.groups.time, f.times.am)).toBeChecked()
  await expect(checkbox(page, f.lights)).toBeChecked()
  await expect(checkbox(page, f.parking)).toBeChecked()
  await expect(live(page).locator('p').first()).toHaveText('No courts open today')
  await expect(live(page)).toContainText(f.localNote)
  await expect(body(page).getByText(f.emptyTitle)).toBeVisible()
  await expect(body(page).getByText(f.emptyBody)).toBeVisible()
  await expect(rows(page)).toHaveCount(0)

  const links = body(page).getByRole('link', { name: f.clear })
  await expect(links).toHaveCount(2)
  const button = links.nth(1)
  await expect(button).toHaveClass(/btn-court/)
  expect(await button.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(20, 83, 45)')

  for (const index of [0, 1]) {
    await page.goto('/?state=NJ&day=today&time=am&lights=1&parking=1')
    const link = body(page).getByRole('link', { name: f.clear }).nth(index)
    await expect(link).toHaveAttribute('href', '/#courts')
    await link.click()
    await expect(page).toHaveURL(/\/#courts$/)
    await expectResults(page, COMP_08)
    await expect(radio(page, f.groups.state, f.states.all)).toBeChecked()
    await expect(checkbox(page, f.parking)).not.toBeChecked()
  }
})

test('invalid values fall back to the defaults', async ({ page }) => {
  await page.goto('/?day=friday&state=TX&time=noon&lights=yes')
  await expectResults(page, COMP_08)
  await expect(radio(page, f.groups.day, f.days.today)).toBeChecked()
  await expect(checkbox(page, f.lights)).not.toBeChecked()
})

test('changing a filter updates in place, keeps scroll and focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expectResults(page, COMP_08)
  const historyLength = await page.evaluate(() => history.length)
  await page.evaluate(() => {
    ;(window as unknown as { __finderMarker: number }).__finderMarker = 42
    document.querySelector('#courts')!.scrollIntoView()
  })
  const scrollBefore = await page.evaluate(() => window.scrollY)
  expect(scrollBefore).toBeGreaterThan(0)

  // Click.
  await segment(page, f.groups.day, f.days.sat).click()
  await expect(page).toHaveURL(/\?state=all&day=sat&time=any$/)
  await expect(live(page).locator('p').first()).toHaveText('5 courts open on Saturday')
  await expect(radio(page, f.groups.day, f.days.sat)).toBeFocused()

  // Keyboard: arrow keys move within the radio group.
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/\?state=all&day=today&time=any$/)
  await expectResults(page, COMP_08)
  await expect(radio(page, f.groups.day, f.days.today)).toBeFocused()

  // Keyboard: Space toggles a checkbox.
  await checkbox(page, f.lights).focus()
  await page.keyboard.press('Space')
  await expect(page).toHaveURL(/\?state=all&day=today&time=any&lights=1$/)
  await expect(checkbox(page, f.lights)).toBeFocused()

  const after = await page.evaluate(() => ({
    marker: (window as unknown as { __finderMarker?: number }).__finderMarker,
    scrollY: window.scrollY,
    historyLength: history.length,
  }))
  expect(after.marker).toBe(42)
  expect(after.scrollY).toBe(scrollBefore)
  expect(after.historyLength).toBe(historyLength)
})

test('an unchanged count still announces the new selection', async ({ page }) => {
  await page.goto('/?state=CO&day=tomorrow')
  await expectResults(page, COMP_10)
  // Both CO courts have free parking, so the visible count line does not change.
  await checkbox(page, f.parking).click()
  await expect(page).toHaveURL(/parking=1/)
  await expect(live(page)).toContainText(`${f.groups.mustHave}: ${f.parking}`)
  await expect(live(page).locator('p').first()).toHaveText(COMP_10.count)
})

test('rapid toggles end with rows that match the final URL', async ({ page }) => {
  await page.goto('/')
  await expectResults(page, COMP_08)
  await segment(page, f.groups.state, f.states.CO).click()
  await segment(page, f.groups.day, f.days.tomorrow).click()
  await segment(page, f.groups.state, f.states.CA).click()
  await segment(page, f.groups.day, f.days.sat).click()
  await segment(page, f.groups.state, f.states.CO).click()
  await expect(page).toHaveURL(/\?state=CO&day=sat&time=any$/)
  await expect(live(page).locator('p').first()).toHaveText('2 courts open on Saturday')
  await expect.poll(() => names(page)).toEqual(['Northridge Park', 'Redstone Park'])
  await expect(radio(page, f.groups.state, f.states.CO)).toBeChecked()
  await expect(radio(page, f.groups.day, f.days.sat)).toBeChecked()
})

test('Back and Forward restore results and checked controls', async ({ page }) => {
  await page.goto('/?day=sat')
  await expect(live(page).locator('p').first()).toHaveText('5 courts open on Saturday')
  await page.goto('/?state=CO')
  await expect(radio(page, f.groups.state, f.states.CO)).toBeChecked()
  await page.goBack()
  await expect(page).toHaveURL(/\?day=sat$/)
  await expect(live(page).locator('p').first()).toHaveText('5 courts open on Saturday')
  await expect(radio(page, f.groups.day, f.days.sat)).toBeChecked()
  await expect(radio(page, f.groups.state, f.states.all)).toBeChecked()
  await page.goForward()
  await expect(page).toHaveURL(/\?state=CO$/)
  await expect(radio(page, f.groups.state, f.states.CO)).toBeChecked()
  await expect(radio(page, f.groups.day, f.days.today)).toBeChecked()
})

test('controls are labelled, 44px tall and show a visible focus ring', async ({ page }) => {
  await page.goto('/')
  await expect(live(page)).toHaveCount(1)
  for (const group of [f.groups.state, f.groups.day, f.groups.time, f.groups.mustHave]) {
    await expect(body(page).getByRole('group', { name: group })).toBeVisible()
  }
  const controls = body(page).locator('input[type="radio"], input[type="checkbox"]')
  const count = await controls.count()
  expect(count).toBe(4 + 3 + 4 + 2)
  for (let i = 0; i < count; i++) {
    const name = await controls.nth(i).evaluate((el) => {
      const input = el as HTMLInputElement
      return input.labels?.[0]?.textContent?.trim() ?? ''
    })
    expect(name, `control ${i} has a label`).not.toBe('')
  }
  for (const box of [
    ...(await body(page).locator('fieldset label').all()),
  ]) {
    const rect = await box.boundingBox()
    expect(rect?.height ?? 0).toBeGreaterThanOrEqual(44)
  }

  await radio(page, f.groups.state, f.states.all).focus()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, f.groups.state, f.states.CO)).toBeFocused()
  const ring = await radio(page, f.groups.state, f.states.CO).evaluate((el) => {
    const style = getComputedStyle(el)
    return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor, offset: style.outlineOffset, h: el.getBoundingClientRect().height }
  })
  expect(ring).toEqual({ style: 'solid', width: '3px', color: 'rgb(37, 99, 235)', offset: '2px', h: 44 })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the same URLs render the same rows and "Show courts" submits the form', async ({ page }) => {
    await page.goto('/?state=CO&day=tomorrow')
    await expect(body(page)).toBeVisible()
    await expectResults(page, COMP_10)
    await expect(row(page, 'Northridge Park')).toBeVisible()
    await expect(finder(page).locator('[aria-busy="true"]')).toBeHidden()

    await page.goto('/?day=sat')
    await expect(row(page, 'Memorial Park')).toContainText('Closed Saturday for resurfacing')

    await page.goto('/')
    await expectResults(page, COMP_08)
    const show = body(page).getByRole('button', { name: f.submitNoScript })
    await expect(show).toBeVisible()
    await segment(page, f.groups.state, f.states.CO).click()
    await segment(page, f.groups.day, f.days.tomorrow).click()
    await Promise.all([page.waitForURL(/\?state=CO&day=tomorrow&time=any$/), show.click()])
    await expectResults(page, COMP_10)
    expect(await chips(page, 'Redstone Park')).toEqual(['8:00 am', '10:30 am', '3:00 pm'])

    // The finder sits between its heading and How it works.
    const order = await page.evaluate(() => {
      const top = (el: Element | null) => el?.getBoundingClientRect().top ?? NaN
      return {
        heading: top(document.querySelector('#finder-heading')),
        body: top(document.querySelector('[data-finder-body]')),
        next: top(document.querySelector('#courts + section')),
      }
    })
    expect(order.body).toBeGreaterThan(order.heading)
    expect(order.next).toBeGreaterThan(order.body)
  })
})

for (const width of [1280, 390]) {
  test(`finder screenshots for comps 08–11 at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    for (const [comp, url] of [
      ['08-finder-today', '/'],
      ['09-finder-saturday-closure', '/?day=sat'],
      ['10-finder-filtered', '/?state=CO&day=tomorrow'],
      ['11-finder-empty', '/?state=NJ&day=today&time=am&lights=1&parking=1'],
    ] as const) {
      await page.goto(url)
      await expect(body(page)).toBeVisible()
      const shot = await finder(page).screenshot()
      await testInfo.attach(`${comp}-${width}`, { body: shot, contentType: 'image/png' })
    }
  })
}
