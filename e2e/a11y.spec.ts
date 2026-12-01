import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

for (const width of [1280, 390]) {
  test(`axe finds no violations at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}

test('keyboard reaches every visible control with a visible focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')

  // Tag every visible focusable control so we can tell which ones Tab reached.
  const expected = await page.evaluate(() => {
    const selector = 'a[href], button, summary, input, select, textarea'
    let count = 0
    for (const element of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const style = getComputedStyle(element)
      const box = element.getBoundingClientRect()
      const visible =
        style.visibility !== 'hidden' && style.display !== 'none' && box.width > 0 && box.height > 0
      if (visible && !element.matches(':disabled')) {
        element.dataset.e2eFocusId = String(count++)
      }
    }
    return count
  })
  expect(expected).toBeGreaterThan(0)

  const reached = new Set<string>()
  let first: string | null = null
  for (let i = 0; i < expected * 2 + 10; i++) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element || element === document.body) return null
      const style = getComputedStyle(element)
      return {
        id: element.dataset.e2eFocusId ?? null,
        tag: element.tagName,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineColor: style.outlineColor,
        outlineOffset: style.outlineOffset,
        height: element.getBoundingClientRect().height,
      }
    })
    if (!focused) continue
    if (focused.id !== null && focused.id === first) break
    first ??= focused.id

    expect(focused, `focus ring on ${focused.tag}`).toMatchObject({
      outlineStyle: 'solid',
      outlineWidth: '3px',
      outlineColor: 'rgb(37, 99, 235)',
      outlineOffset: '2px',
    })
    expect(focused.height, `${focused.tag} height`).toBeGreaterThanOrEqual(44)
    if (focused.id !== null) reached.add(focused.id)
  }

  expect(reached.size).toBe(expected)
})
