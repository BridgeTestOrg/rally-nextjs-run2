import type { ComponentProps } from 'react'
import { describe, expect, test, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { CourtRow as CourtRowData } from '../lib/courts'
import { content } from '../lib/content'
import type { Filters } from '../lib/filters'

// next/form and next/link need the App Router context; under jsdom they are
// plain elements with the same attributes.
vi.mock('next/form', () => ({
  default: (
    props: ComponentProps<'form'> & { replace?: boolean; scroll?: boolean; prefetch?: boolean },
  ) => {
    const native = { ...props }
    delete native.replace
    delete native.scroll
    delete native.prefetch
    return <form {...native} />
  },
}))
vi.mock('next/link', () => ({
  default: ({ href, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props} />,
}))

const { CourtRow, courtMeta } = await import('../app/_sections/finder/CourtRow')
const { Results, countLine } = await import('../app/_sections/finder/Results')
const { FilterForm } = await import('../app/_sections/finder/FilterForm')

const f = content.finder

const DEFAULTS: Filters = { state: 'all', day: 'today', time: 'any', lights: false, parking: false }

function row(overrides: Partial<CourtRowData> = {}): CourtRowData {
  return {
    id: 'ocean-park',
    name: 'Ocean Park',
    city: 'Santa Monica',
    state: 'CA',
    timeZone: 'America/Los_Angeles',
    courts: 2,
    lights: true,
    parking: false,
    closed: false,
    statusText: 'Open until 10 pm',
    closedReason: null,
    slots: [
      { hhmm: '17:00', at: '2026-11-17T17:00:00-08:00' },
      { hhmm: '19:30', at: '2026-11-17T19:30:00-08:00' },
    ],
    ...overrides,
  }
}

const closedRow = row({
  id: 'memorial-park',
  name: 'Memorial Park',
  closed: true,
  statusText: 'Closed Saturday for resurfacing',
  closedReason: 'resurfacing',
  slots: [],
})

function liveRegion(container: HTMLElement): HTMLElement {
  const region = container.querySelector<HTMLElement>('[aria-live]')
  if (!region) throw new Error('no live region')
  return region
}

describe('Results count line', () => {
  test('one open row reads "1 court open tomorrow"', () => {
    const { container } = render(
      <Results rows={[row()]} count={1} filters={{ ...DEFAULTS, day: 'tomorrow' }} />,
    )
    expect(liveRegion(container).getAttribute('aria-live')).toBe('polite')
    expect(within(liveRegion(container)).getByText('1 court open tomorrow')).toBeDefined()
  })

  test('several open rows read "{n} courts open today"', () => {
    const rows = [row(), row({ id: 'b', name: 'B' }), row({ id: 'c', name: 'C' })]
    const { container } = render(<Results rows={rows} count={3} filters={DEFAULTS} />)
    expect(within(liveRegion(container)).getByText('3 courts open today')).toBeDefined()
    expect(screen.getAllByRole('listitem').filter((li) => li.dataset.courtId)).toHaveLength(3)
  })

  test('all-closed rows read "No courts open on Saturday" and stay listed, with no empty box', () => {
    const { container } = render(
      <Results rows={[closedRow]} count={0} filters={{ ...DEFAULTS, day: 'sat' }} />,
    )
    expect(within(liveRegion(container)).getByText('No courts open on Saturday')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Memorial Park' })).toBeDefined()
    expect(screen.queryByText(f.emptyTitle)).toBeNull()
    expect(screen.getAllByRole('link', { name: f.clear })).toHaveLength(1)
  })

  test('the count uses the supplied open count, not the list length', () => {
    expect(countLine(0, 'today')).toBe('No courts open today')
    expect(countLine(1, 'sat')).toBe('1 court open on Saturday')
    expect(countLine(4, 'today')).toBe('4 courts open today')
  })

  test('the count-line "Clear filters" link sits outside the live region and goes to /#courts', () => {
    const { container } = render(<Results rows={[row()]} count={1} filters={DEFAULTS} />)
    const link = screen.getByRole('link', { name: f.clear })
    expect(link.getAttribute('href')).toBe('/#courts')
    expect(liveRegion(container).contains(link)).toBe(false)
    expect(within(liveRegion(container)).getByText(f.localNote)).toBeDefined()
  })

  test('an empty list shows the dashed box, two "Clear filters" links and the local note', () => {
    const { container } = render(
      <Results rows={[]} count={0} filters={{ ...DEFAULTS, state: 'NJ', time: 'am', lights: true, parking: true }} />,
    )
    expect(within(liveRegion(container)).getByText('No courts open today')).toBeDefined()
    expect(within(liveRegion(container)).getByText(f.localNote)).toBeDefined()
    expect(screen.getByText(f.emptyTitle)).toBeDefined()
    expect(screen.getByText(f.emptyBody)).toBeDefined()
    const links = screen.getAllByRole('link', { name: f.clear })
    expect(links).toHaveLength(2)
    for (const link of links) expect(link.getAttribute('href')).toBe('/#courts')
    expect(links[1].className).toContain('btn-court')
    expect(screen.queryByRole('list')).toBeNull()
  })

  test('the live region announces the selected filters from content strings', () => {
    const { container } = render(
      <Results rows={[]} count={0} filters={{ state: 'NJ', day: 'today', time: 'am', lights: true, parking: true }} />,
    )
    expect(liveRegion(container).textContent).toContain(
      `${f.groups.state}: ${f.states.NJ}. ${f.groups.day}: ${f.days.today}. ${f.groups.time}: ${f.times.am}. ${f.groups.mustHave}: ${f.lights}, ${f.parking}.`,
    )
  })
})

describe('CourtRow', () => {
  test('meta line with and without lights and parking', () => {
    expect(courtMeta(row({ lights: true, parking: true, city: 'Highlands Ranch', state: 'CO', courts: 4 }))).toBe(
      'Highlands Ranch, CO · 4 courts · lights · free parking',
    )
    expect(courtMeta(row({ lights: true, parking: false }))).toBe('Santa Monica, CA · 2 courts · lights')
    expect(courtMeta(row({ lights: false, parking: false }))).toBe('Santa Monica, CA · 2 courts')
    expect(courtMeta(row({ lights: false, parking: true }))).toBe('Santa Monica, CA · 2 courts · free parking')
  })

  test('open row: badge count and chips in the court time zone under TZ=UTC', () => {
    expect(process.env.TZ).toBe('UTC')
    render(
      <ul>
        <CourtRow row={row()} />
      </ul>,
    )
    expect(screen.getByText('2 open').getAttribute('data-variant')).toBe('open')
    expect(screen.getByText('Open until 10 pm')).toBeDefined()
    // 17:00 and 19:30 Los Angeles time, not 01:00 / 03:30 UTC.
    expect(screen.getByText('5:00 pm')).toBeDefined()
    expect(screen.getByText('7:30 pm')).toBeDefined()
    expect(screen.queryByText(/am$/)).toBeNull()
  })

  test('closed row: Closed badge, reason in the status line, grey card and no chips', () => {
    const { container } = render(
      <ul>
        <CourtRow row={closedRow} />
      </ul>,
    )
    expect(screen.getByText(f.closedBadge).getAttribute('data-variant')).toBe('closed')
    expect(screen.getByText('Closed Saturday for resurfacing')).toBeDefined()
    const card = container.querySelector('li[data-court-id="memorial-park"]')
    expect(card?.getAttribute('data-closed')).toBe('true')
    expect(card?.className).toContain('bg-badge-grey/50')
    expect(card?.querySelectorAll('li')).toHaveLength(0)
  })
})

describe('FilterForm', () => {
  test('fieldsets, legends, names, values and default checks', () => {
    const { container } = render(
      <FilterForm filters={{ state: 'CO', day: 'tomorrow', time: 'pm', lights: true, parking: false }} />,
    )
    const form = screen.getByRole('form', { name: f.formLabel })
    expect(form.getAttribute('action')).toBe('/')

    const legends = Array.from(container.querySelectorAll('fieldset > legend')).map((l) => l.textContent)
    expect(legends).toEqual([f.groups.state, f.groups.day, f.groups.time, f.groups.mustHave])

    const radios = (name: string) =>
      Array.from(container.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${name}"]`))
    expect(radios('state').map((r) => r.value)).toEqual(['all', 'CO', 'CA', 'NJ'])
    expect(radios('day').map((r) => r.value)).toEqual(['today', 'tomorrow', 'sat'])
    expect(radios('time').map((r) => r.value)).toEqual(['any', 'am', 'pm', 'eve'])
    expect(radios('state').filter((r) => r.checked).map((r) => r.value)).toEqual(['CO'])
    expect(radios('day').filter((r) => r.checked).map((r) => r.value)).toEqual(['tomorrow'])
    expect(radios('time').filter((r) => r.checked).map((r) => r.value)).toEqual(['pm'])

    const lights = screen.getByRole('checkbox', { name: f.lights }) as HTMLInputElement
    const parking = screen.getByRole('checkbox', { name: f.parking }) as HTMLInputElement
    expect([lights.name, lights.value, lights.checked]).toEqual(['lights', '1', true])
    expect([parking.name, parking.value, parking.checked]).toEqual(['parking', '1', false])

    for (const [label, key] of [
      [f.states.CO, 'CO'],
      [f.days.sat, 'sat'],
      [f.times.eve, 'eve'],
    ] as const) {
      expect((screen.getByRole('radio', { name: label }) as HTMLInputElement).value).toBe(key)
    }
  })

  test('a new filters prop re-checks the native controls without moving focus', () => {
    const { rerender } = render(<FilterForm filters={DEFAULTS} />)
    const before = screen.getByRole('radio', { name: f.days.today }) as HTMLInputElement
    before.focus()
    rerender(<FilterForm filters={{ ...DEFAULTS, day: 'sat', parking: true }} />)
    expect((screen.getByRole('radio', { name: f.days.sat }) as HTMLInputElement).checked).toBe(true)
    expect(before.checked).toBe(false)
    expect((screen.getByRole('checkbox', { name: f.parking }) as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(before)
  })
})
