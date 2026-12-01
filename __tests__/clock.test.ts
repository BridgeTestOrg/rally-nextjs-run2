import { afterEach, describe, expect, test } from 'vitest'
import { now } from '../lib/clock'

const original = process.env.RALLY_NOW

afterEach(() => {
  if (original === undefined) delete process.env.RALLY_NOW
  else process.env.RALLY_NOW = original
})

describe('now', () => {
  test('unset returns the real time', () => {
    delete process.env.RALLY_NOW
    expect(Math.abs(now().getTime() - Date.now())).toBeLessThan(1000)
  })

  test('honours an ISO time with an offset', () => {
    process.env.RALLY_NOW = '2026-11-17T17:40:00-07:00'
    expect(now().toISOString()).toBe('2026-11-18T00:40:00.000Z')
  })

  test('honours a Z offset', () => {
    process.env.RALLY_NOW = '2026-11-18T00:40:00Z'
    expect(now().toISOString()).toBe('2026-11-18T00:40:00.000Z')
  })

  test.each([
    ['no offset', '2026-11-17T17:40:00'],
    ['garbage', 'not a date'],
    ['empty', ''],
    ['date only', '2026-11-17'],
    ['impossible date', '2026-02-30T10:00:00Z'],
    ['bad hour', '2026-11-17T25:00:00Z'],
  ])('%s throws an error naming RALLY_NOW', (_label, value) => {
    process.env.RALLY_NOW = value
    expect(() => now()).toThrow(/RALLY_NOW/)
  })

  test('does not echo the configured value', () => {
    process.env.RALLY_NOW = 'secret-looking-value'
    expect(() => now()).toThrow(/^(?!.*secret-looking-value).*$/)
  })

  test('reads the variable on every call', () => {
    process.env.RALLY_NOW = '2026-11-17T17:40:00-07:00'
    expect(now().toISOString()).toBe('2026-11-18T00:40:00.000Z')
    process.env.RALLY_NOW = '2026-11-21T09:00:00-08:00'
    expect(now().toISOString()).toBe('2026-11-21T17:00:00.000Z')
  })
})
