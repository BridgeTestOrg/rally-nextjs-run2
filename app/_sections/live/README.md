# RNL-4 — Live conditions section

## What changed

The Foundation shell at `#live` is now the real "Live conditions" section:
three city cards streamed behind a `<Suspense>` boundary, a same-size
skeleton while loading, a per-city unavailable card, a single notice when
every city is down, and a freshness stamp under the cards.

## Why

AC-5 and AC-8 of the RNL-1 epic: the rest of the page must never wait for the
National Weather Service, the swap from skeleton to cards must shift layout
by less than 0.1, and loading must be announced and respect reduced motion.

## How it works

- **`Section.tsx`** (synchronous) renders the eyebrow and heading in the
  prerendered shell, then one persistent `aria-live="polite"` container that
  holds `<Suspense>`. The fallback is `LiveSkeleton` plus the
  `stampLoading` line, which sits **outside** the `aria-busy="true"` subtree
  so it is announced. It reads no clock, weather or request value.
- **`LiveCards.tsx`** (async) does `await connection()`, then `now()` once,
  then `getConditions(instant)` once. A rejection is logged once with
  `console.error` on the server and rendered as the all-unavailable notice
  with the stamp computed from the captured instant (no error details reach
  the browser). No UI-level caching. The root carries `aria-busy="false"`.
  When any city is available it renders one `LiveCard` per entry in the
  returned CO, CA, NJ order; otherwise one `Notice`.
- **`LiveCard.tsx`** shows the city heading (`{city}, {state}`) and local time,
  then by state:
  - available — verdict `Badge` (`not_today` → `verdicts.notToday`), divider,
    Temp/Wind/Rain in a `<dl>`, next-open line in `court-2`;
  - weather unavailable with a slot — divider, `cityUnavailable` and
    `cityUnavailableNote`, in the same card box and minimum height;
  - no slot in the next week (`nextOpen === null`) — only `noOpenSlot`.
- **`stamp.ts`** (pure, unit-tested):
  - `nextOpenText` compares local calendar dates (an `Intl` `en-CA`
    day ordinal per time zone), so today/tomorrow/later is right across DST
    and year ends and never depends on the server `TZ`;
  - `stampText` uses the oldest `updatedAt` of the available entries
    ("just now" at 0 min), else the newest `checkedAt` ("last checked N min
    ago"); ages are floored and clamped at 0, and an empty list counts as
    checked at the instant.
- **`live.module.css`** — compiled as plain global CSS, because
  `next.config.ts` routes every `*.css` file through the Tailwind Turbopack
  loader and re-emits it as `*.css` (so CSS-module scoping does not apply).
  Components import it for its side effect and use `live-`-prefixed class
  names. It holds the shared `.live-grid` (three columns above 1024px,
  one at and below), the shared `.live-card` box with a `min-block-size` used by
  both the skeleton and the real cards, the shared `.live-status` line box, the
  1.4 s shimmer (`animation: none` under `prefers-reduced-motion`) and the
  dashed notice.
- **`conditions-unavailable.svg`** is a byte-for-byte copy of
  `rally-brief/design/assets/conditions-unavailable.svg`, rendered at 28px
  with `alt=""` through a static import.

All visible copy comes from `content.live` in `content/rally.json`.

## Known, accepted differences from the comps

- The stamp sits **under** the cards (the ticket's placement), where comps
  04–07 show it beside or under the heading.
- Under the fixed `RALLY_NOW` the stamp reads "updated just now" / "last
  checked 0 min ago" instead of the comps' "5 min ago".
- The phone comp 06 shows a shorter Hoboken card; the unavailable card keeps
  the shared minimum height so the grid stays even.

## Validation

- `npm test` — `__tests__/live.test.tsx` (stamp, next-open wording, card
  states, the `LiveCards` rejection path).
- `npm run build` — `/` is a Partial Prerender; the shell holds the heading
  and the loading fallback, with no weather or clock read at build time.
- `npx playwright test e2e/live` — `live.spec.ts` (default),
  `live.weather-slow.spec.ts` (one cold-cache test: page first, announced
  skeleton, 1.4 s shimmer, reduced motion, CLS < 0.1),
  `live.weather-fail-one.spec.ts` (comp 06) and
  `live.weather-fail-all.spec.ts` (comp 07).
