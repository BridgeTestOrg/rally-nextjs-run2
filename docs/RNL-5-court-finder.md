# RNL-5 — Court finder

## What changed

The Court finder shell from Foundation (RNL-2) is now the working
"Find an open court" section at `#courts`:

- URL-driven filters (`?state=&day=&time=&lights=1&parking=1`) in a
  `next/form` GET form that submits on every change;
- server-rendered results from `parseFilters` and `queryCourts(filters, now())`
  (RNL-3), with the count line, the local-time note, "Clear filters" links,
  closed rows and the dashed empty state;
- a static loading placeholder and a JavaScript-off path that shows the same
  rows and a "Show courts" submit button.

## Why

AC-6 (finder from a URL, no-JS submit, closed and empty states) and the
finder's part of AC-1 and AC-8 (copy from `content/rally.json`, labelled
44px controls with a visible focus ring, announced results, focus kept on the
changed control).

## How it works

- **Section** (`Section.tsx`) — the anchor, eyebrow and heading are static.
  Below them an unkeyed `<Suspense fallback={<FinderSkeleton />}>` wraps
  `FinderBody`. The page segment keeps its React identity across query-only
  navigations (the installed router builds the segment state key without
  search params; see `next/dist/client/components/layout-router.js`), so the
  mounted form and live region update in place and focus stays put.
- **Body** (`FinderBody.tsx`, async Server Component) — awaits `searchParams`,
  then `connection()`, then `parseFilters(...)` and one
  `queryCourts(filters, now())`. Only normalized filters reach the query.
- **Form** (`FilterForm.tsx`, client) — `<Form action="/" scroll={false}
  replace>`. State, Day and Time are native radio groups in fieldsets; the
  must-haves are `lights`/`parking` checkboxes with `value="1"`. Inputs are
  uncontrolled (`defaultChecked`); `onChange` calls `requestSubmit()`, so the
  URL always carries all three radio keys. An effect re-checks inputs when a
  committed navigation (Back/Forward, a link) brings different filters; it
  writes only mismatches and never focuses, resets or resubmits. A small
  pending marker (cleared on `popstate`) stops an older committed snapshot
  from overwriting a newer selection the user has already submitted.
- **Controls and the a11y sweep** — as in the waitlist's segmented control,
  only the checked radio (the group's tab stop) covers its whole segment, so
  it carries the 44px target and the global 3px `#2563EB` ring; unchecked
  radios are zero-size, reached with the arrow keys and clicked through their
  labels. Each checkbox covers its whole row the same way, with a decorative
  box drawn beside the label.
- **Results** (`Results.tsx`) — one persistent `aria-live="polite"` region
  holds the count line (`countOne`/`countMany`/`countNone` with
  `dayPhrases`), `localNote`, and a screen-reader-only line naming the
  selected state, day, time and must-haves, all from `content.finder`, so a
  change is announced even when the count text is unchanged. The count-line
  "Clear filters" link (`/#courts`) sits outside the region. Rows render in
  query order; only an empty row array shows the dashed box with a second
  "Clear filters" as the court-variant `Button`.
- **Row** (`CourtRow.tsx`) — meta from `meta` + `metaLights` + `metaParking`,
  `statusText` as given, `Badge` `open` (`openCount`) or `closed`, and chips
  from `time(new Date(slot.at), row.timeZone)`. Closed rows are grey with no
  chips. `row.closed` alone picks the styling.
- **JavaScript off** — under Cache Components the shell is prerendered, so
  the finder body always streams out of order into a hidden
  `<div hidden id="S:…">` at the end of `<body>` that a script swaps in.
  Without scripts it would stay hidden behind the skeleton. A `<noscript>`
  style in `Section.tsx` hides the skeleton, reveals that segment (matched by
  `data-finder-body`), and orders it after the finder heading using
  `body { display: flex }` and `main { display: contents }`. The reveal is in
  Tailwind's `theme` layer so it outranks preflight's layered
  `[hidden] { display: none !important }`. Nothing in it applies when scripts
  run.

## Differences from the ticket's listed contracts

- `Results` takes `filters` (the whole normalized selection) instead of
  `day`, because the screen-reader announcement needs every selected value.
- `format.time` takes a `Date`, so chips call `time(new Date(slot.at), tz)`.
- The count-line "Clear filters" link uses `next/link` (the repository's lint
  rule forbids a bare `<a href="/…">`); the empty-state one is the shared
  `Button` link.
- The design comps and `rally-brief/` files are not in this worktree; the
  layout follows the ticket's written comp values and `globals.css` tokens.

## Key files

| Area | Files |
|---|---|
| Section and body | `app/_sections/finder/{Section,FinderBody,FinderSkeleton}.tsx` |
| Form | `app/_sections/finder/FilterForm.tsx` |
| Results | `app/_sections/finder/{Results,CourtRow}.tsx` |
| Tests | `__tests__/finder.test.tsx`, `e2e/finder.spec.ts` |

No API, configuration or database change. `app/page.tsx`, `lib/**`, content
and other sections are unchanged.

## Validation

```sh
npm run lint
npm test                               # __tests__/finder.test.tsx under TZ=UTC
npm run build                          # / stays a partial prerender
npx playwright test e2e/finder.spec.ts e2e/a11y.spec.ts e2e/layout.spec.ts e2e/page.spec.ts --project=default
```

`e2e/finder.spec.ts` attaches finder screenshots for comps 08–11 at 1280px
and 390px to the Playwright report.
