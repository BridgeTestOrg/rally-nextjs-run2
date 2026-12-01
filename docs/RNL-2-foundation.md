# RNL-2 — Rally Foundation

## What changed

The create-next-app placeholder at `/` is replaced by the Rally page frame:
header, hero (CSS court drawing and a time-zone "Near you" card), heading-only
shells for Live (`#live`), Finder (`#courts`) and Waitlist (`#waitlist`), How it
works (`#how`), FAQ (`#faq`) and the footer. It also lands the shared building
blocks the later Rally tickets use, plus the browser-test harness and CI.

## Why

Foundation is the epic's first change through CI, review and merge. Later
tickets (RNL-3 to RNL-6) each replace one section folder and reuse the content,
formatting, clock, Badge and Button modules, and the e2e harness.

## How it works

- **Content** — `content/rally.json` is a byte-for-byte copy of the brief's
  file. `lib/content.ts` exports the typed `content` and
  `fill(template, values)`, which replaces `{name}` placeholders whose key is an
  own key of `values` (literally) and leaves unknown placeholders untouched.
  Every visible string, `aria-label` and metadata value comes from `content`.
- **Formatting** — `lib/format.ts` exports `time`, `hour`, `date` and
  `weekday(instant, timeZone)`. Each composes `Intl.DateTimeFormat('en-US',
  { timeZone })` parts with a plain ASCII space and a lowercase day period, and
  never reads the process or browser zone.
- **Clock** — `lib/clock.ts` exports `now(): Date`, the app's only clock, owned
  by Foundation; RNL-3 to RNL-6 call it read-only. An absent `RALLY_NOW` means
  real time. Otherwise it must be ISO 8601 with an explicit `Z`/`±HH:MM` offset
  and a real calendar date, or `now()` throws an error naming `RALLY_NOW`. The
  variable is read on every call. Server-side only; with `cacheComponents`,
  Server Components call it only after `await connection()` inside Suspense. No
  Foundation component calls it.
- **Theme** — `app/globals.css` defines `styles.md` colours, badge pairs, radii
  and fonts as Tailwind `@theme` tokens, a 1160px container (24px gutter, 16px at
  ≤520px), 72px/56px section padding, inclusive ≤1024/≤768/≤520px queries, a
  global `:focus-visible` ring (3px `#2563EB`, 2px offset) with a white halo on
  court-green surfaces, and a `prefers-reduced-motion` guard that turns off
  animation. `app/layout.tsx` loads Bricolage Grotesque (variable, with the
  optical-size axis) and Inter (400–700) via `next/font/google` and sets the
  metadata from `content.site`.
- **Hero card** — `HeroCard` (client) reads the browser zone with
  `useSyncExternalStore` whose server snapshot is `null`, so the server HTML and
  hydration always show the default card; after hydration a zone in
  `card.byTimeZone` swaps to "Near you". The card has a fixed height per
  breakpoint so the swap causes no layout shift. No effect, no
  `suppressHydrationWarning`.
- **Page** — `app/page.tsx` is synchronous and awaits nothing. It passes the
  unresolved `searchParams` promise to `FinderSection`, which neither awaits nor
  reads it.
- **Shared components** — `Badge` (`playable | breezy | not_today | open |
  closed | success | duplicate`) and `Button` (`ball | ghost | court`; a link
  with `href`, else a native `<button type="button">`; `loading` adds a spinner,
  `aria-busy`, native `disabled` on buttons, and an inert `role="link"
  aria-disabled` element with no `href` on links).

## Key files

| Area | Files |
|---|---|
| Content and utilities | `content/rally.json`, `lib/content.ts`, `lib/format.ts`, `lib/clock.ts` |
| Layout and theme | `app/layout.tsx`, `app/globals.css`, `public/logo.svg` |
| Components | `app/_components/{Header,Hero,CourtArt,HeroCard,HowItWorks,Faq,Footer,SectionHeading,Badge,Button}.tsx` |
| Section shells | `app/_sections/{live,finder,waitlist}/Section.tsx` |
| Route | `app/page.tsx` |
| Tests | `__tests__/{page,format,clock}.test.ts(x)`, `e2e/{fixtures.ts,page,hero,layout,a11y}.spec.ts` |
| Harness and CI | `playwright.config.ts`, `e2e/reset-db.mjs`, `e2e/weather-stub.mjs`, `e2e/README.md`, `.github/workflows/ci.yml` |

## Configuration and data impact

- Settings read server-side: `RALLY_NOW` (via `lib/clock.ts`). `WEATHER_URL`
  and `DATABASE_PATH` are only set for the e2e servers here; later tickets read
  them.
- `.gitignore` ignores `/data/rally.db*` (plus the existing test output folders).
- New exact-pinned dev dependency: `@axe-core/playwright`. New scripts:
  `e2e` (`playwright test`) and `test:e2e` (`npm run build && playwright test`).
- No database, migration or API change.

## Usage and validation

```sh
npm run lint
npm test                      # unit tests (also TZ=UTC / TZ=America/New_York)
npm run build
npx playwright install chromium && npm run e2e   # see e2e/README.md
```
