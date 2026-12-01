import { test as base, expect } from '@playwright/test'

/**
 * Every spec imports `test` and `expect` from here, not from @playwright/test.
 * The `page` fixture records each console error and uncaught page error and
 * fails the test if any were recorded.
 */
export const test = base.extend({
  page: async ({ page }, run) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`)
    })
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`)
    })
    await run(page)
    expect(errors, 'browser console and page errors').toEqual([])
  },
})

export { expect }
