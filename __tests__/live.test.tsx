import { afterEach, describe, expect, test, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ConditionsEntry } from '../lib/conditions'
import { content, fill } from '../lib/content'
import { LiveCard } from '../app/_sections/live/LiveCard'
import { nextOpenText, stampText } from '../app/_sections/live/stamp'

const { live } = content

// The comp clock: 17:40 in Denver, 16:40 in Los Angeles, 19:40 in New York.
const INSTANT = new Date('2026-11-17T17:40:00-07:00')
const minutesBefore = (minutes: number) =>
  new Date(INSTANT.getTime() - minutes * 60_000).toISOString()

function entry(overrides: Partial<ConditionsEntry> = {}): ConditionsEntry {
  return {
    city: 'Highlands Ranch',
    state: 'CO',
    available: true,
    nextOpen: {
      courtId: 'northridge-park',
      courtName: 'Northridge Park',
      time: '2026-11-17T18:00:00-07:00',
    },
    tempF: 41,
    windMph: 14,
    rainPct: 10,
    verdict: 'breezy',
    updatedAt: INSTANT.toISOString(),
    timeZone: 'America/Denver',
    checkedAt: INSTANT.toISOString(),
    ...overrides,
  }
}

const down = (overrides: Partial<ConditionsEntry> = {}) =>
  entry({
    available: false,
    tempF: null,
    windMph: null,
    rainPct: null,
    verdict: null,
    updatedAt: null,
    ...overrides,
  })

describe('stampText', () => {
  test('age 0 reads "updated just now"', () => {
    expect(stampText([entry()], INSTANT)).toBe(live.stampJustNow)
    expect(live.stampJustNow).toBe('National Weather Service · updated just now')
  })

  test('5 minutes old reads "updated 5 min ago"', () => {
    expect(stampText([entry({ updatedAt: minutesBefore(5) })], INSTANT)).toBe(
      'National Weather Service · updated 5 min ago',
    )
  })

  test('floors partial minutes', () => {
    expect(stampText([entry({ updatedAt: minutesBefore(5.9) })], INSTANT)).toBe(
      'National Weather Service · updated 5 min ago',
    )
  })

  test('mixed ages use the oldest available updatedAt', () => {
    const entries = [
      entry({ updatedAt: minutesBefore(2) }),
      entry({ state: 'CA', updatedAt: minutesBefore(7) }),
      entry({ state: 'NJ', updatedAt: minutesBefore(4) }),
    ]
    expect(stampText(entries, INSTANT)).toBe('National Weather Service · updated 7 min ago')
  })

  test('ignores unavailable entries when any city is available', () => {
    const entries = [
      entry({ updatedAt: minutesBefore(1) }),
      down({ state: 'NJ', checkedAt: minutesBefore(30) }),
    ]
    expect(stampText(entries, INSTANT)).toBe('National Weather Service · updated 1 min ago')
  })

  test('a future updatedAt clamps to "just now"', () => {
    const future = new Date(INSTANT.getTime() + 3 * 60_000).toISOString()
    expect(stampText([entry({ updatedAt: future })], INSTANT)).toBe(live.stampJustNow)
  })

  test('all unavailable reads "last checked" from the newest checkedAt', () => {
    const entries = [
      down({ checkedAt: minutesBefore(9) }),
      down({ state: 'CA', checkedAt: minutesBefore(5) }),
      down({ state: 'NJ', checkedAt: minutesBefore(12) }),
    ]
    expect(stampText(entries, INSTANT)).toBe(
      'National Weather Service · last checked 5 min ago',
    )
  })

  test('all unavailable at the instant reads "last checked 0 min ago"', () => {
    expect(stampText([down()], INSTANT)).toBe(
      'National Weather Service · last checked 0 min ago',
    )
  })

  test('an empty list (rejected fetch) is checked at the instant', () => {
    expect(stampText([], INSTANT)).toBe('National Weather Service · last checked 0 min ago')
  })
})

describe('nextOpenText', () => {
  const slot = (time: string) => ({ courtId: 'x', courtName: 'Northridge Park', time })

  test('today', () => {
    expect(nextOpenText(slot('2026-11-17T18:00:00-07:00'), 'America/Denver', INSTANT)).toBe(
      'Next open: Northridge Park, 6:00 pm',
    )
  })

  test('tomorrow', () => {
    expect(nextOpenText(slot('2026-11-18T07:30:00-07:00'), 'America/Denver', INSTANT)).toBe(
      'Next open: Northridge Park, tomorrow 7:30 am',
    )
  })

  test('any later day names the weekday', () => {
    expect(nextOpenText(slot('2026-11-21T09:00:00-07:00'), 'America/Denver', INSTANT)).toBe(
      'Next open: Northridge Park, Saturday 9:00 am',
    )
  })

  test('null gives the no-slot wording', () => {
    expect(nextOpenText(null, 'America/Denver', INSTANT)).toBe(live.noOpenSlot)
  })

  test('the same slot is tomorrow in New York but today in Los Angeles', () => {
    // 22:30 in Los Angeles is 01:30 the next day in New York.
    const at = new Date('2026-11-17T20:00:00-08:00') // 23:00 in New York
    const next = slot('2026-11-18T06:30:00Z')
    expect(nextOpenText(next, 'America/Los_Angeles', at)).toBe(
      'Next open: Northridge Park, 10:30 pm',
    )
    expect(nextOpenText(next, 'America/New_York', at)).toBe(
      'Next open: Northridge Park, tomorrow 1:30 am',
    )
  })

  test('tomorrow across a DST change and a year end', () => {
    // 1 Nov 2026 is a 25-hour day in Denver; still exactly one calendar day.
    expect(
      nextOpenText(
        slot('2026-11-02T07:00:00-07:00'),
        'America/Denver',
        new Date('2026-11-01T00:30:00-06:00'),
      ),
    ).toBe('Next open: Northridge Park, tomorrow 7:00 am')
    expect(
      nextOpenText(
        slot('2027-01-01T07:00:00-07:00'),
        'America/Denver',
        new Date('2026-12-31T21:00:00-07:00'),
      ),
    ).toBe('Next open: Northridge Park, tomorrow 7:00 am')
  })
})

describe('LiveCard', () => {
  test('an available card shows local time, badge, stats and next open', () => {
    render(<LiveCard entry={entry()} instant={INSTANT} />)
    const card = screen.getByRole('article')
    expect(within(card).getByRole('heading', { level: 3 }).textContent).toBe(
      'Highlands Ranch, CO',
    )
    expect(within(card).getByText('5:40 pm local time')).toBeDefined()
    expect(within(card).getByText(live.verdicts.breezy)).toBeDefined()
    expect(within(card).getByText('41°')).toBeDefined()
    expect(within(card).getByText('14 mph')).toBeDefined()
    expect(within(card).getByText('10%')).toBeDefined()
    expect(within(card).getByText(live.labels.temp)).toBeDefined()
    expect(within(card).getByText(live.labels.wind)).toBeDefined()
    expect(within(card).getByText(live.labels.rain)).toBeDefined()
    expect(within(card).getByText('Next open: Northridge Park, 6:00 pm')).toBeDefined()
  })

  test('not_today maps to the "Not today" label and zero values stay visible', () => {
    render(
      <LiveCard
        entry={entry({ verdict: 'not_today', rainPct: 0, windMph: 0 })}
        instant={INSTANT}
      />,
    )
    expect(screen.getByText(live.verdicts.notToday)).toBeDefined()
    expect(screen.getByText('0%')).toBeDefined()
    expect(screen.getByText('0 mph')).toBeDefined()
  })

  test('an unavailable card shows the message and note and no stats', () => {
    render(
      <LiveCard
        entry={down({
          city: 'Hoboken',
          state: 'NJ',
          timeZone: 'America/New_York',
          nextOpen: {
            courtId: 'pier-a-park',
            courtName: 'Pier A Park',
            time: '2026-11-17T20:30:00-05:00',
          },
        })}
        instant={INSTANT}
      />,
    )
    const card = screen.getByRole('article')
    expect(within(card).getByText('7:40 pm local time')).toBeDefined()
    expect(within(card).getByText(fill(live.cityUnavailable, { city: 'Hoboken' }))).toBeDefined()
    expect(within(card).getByText(live.cityUnavailableNote)).toBeDefined()
    expect(within(card).queryByText(live.labels.temp)).toBeNull()
    expect(within(card).queryByText(/Next open/)).toBeNull()
    expect(card.querySelector('.badge')).toBeNull()
  })

  test('a city with no open slot shows only the no-slot wording', () => {
    render(<LiveCard entry={down({ nextOpen: null })} instant={INSTANT} />)
    const card = screen.getByRole('article')
    expect(within(card).getByText(live.noOpenSlot)).toBeDefined()
    expect(within(card).queryByText(live.cityUnavailableNote)).toBeNull()
    expect(within(card).queryByText(/Conditions unavailable/)).toBeNull()
    expect(within(card).queryByText(live.labels.temp)).toBeNull()
    expect(card.querySelector('.badge')).toBeNull()
  })
})

describe('LiveCards', () => {
  afterEach(() => {
    vi.doUnmock('next/server')
    vi.doUnmock('../lib/conditions')
    vi.resetModules()
    vi.restoreAllMocks()
  })

  test('a rejected getConditions renders the notice with a zero-minute stamp', async () => {
    vi.resetModules()
    vi.doMock('next/server', () => ({ connection: async () => {} }))
    const failure = new Error('boom: secret detail')
    vi.doMock('../lib/conditions', () => ({
      getConditions: vi.fn().mockRejectedValue(failure),
    }))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('RALLY_NOW', '2026-11-17T17:40:00-07:00')
    try {
      const { LiveCards } = await import('../app/_sections/live/LiveCards')
      const element = await LiveCards()
      const { container } = render(element)
      expect(container.querySelector('[aria-busy="false"]')).not.toBeNull()
      expect(screen.getByText(live.allUnavailableTitle)).toBeDefined()
      expect(screen.getByText(live.allUnavailableBody)).toBeDefined()
      expect(screen.queryByRole('article')).toBeNull()
      expect(
        screen.getByText('National Weather Service · last checked 0 min ago'),
      ).toBeDefined()
      expect(container.textContent).not.toContain('secret detail')
      expect(log).toHaveBeenCalledTimes(1)
      expect(log.mock.calls[0]).toContain(failure)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
