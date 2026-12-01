# RNL-6 — Waitlist

## What changed

The empty `#waitlist` shell from Foundation (RNL-2) is now the working "Get on
the court list" waitlist: a versioned SQLite migration, a lazy `node:sqlite`
connection that migrates before first use, an idempotent `join()`, a server
action that validates on the server, and a `useActionState` form with its
error, "Joining…", duplicate and success states (comps 13–17). The same form
works as a plain form post with JavaScript off. No email is ever sent.

## Why

The hero's "Join the waitlist" CTA landed on a heading with no form. The
waitlist collects city-segmented sign-ups, storing each email once even when
two requests arrive together.

## How it works

- **Schema** — `migrations/001_waitlist.sql` creates `waitlist` (`email`
  UNIQUE, CHECK allow-lists on `city` and `level`, `created_at`) and the
  `waitlist_city` index. Plain DDL; the runner owns the transaction.
- **Connection** — `lib/db.ts`:
  - `openDb(path)` creates the parent folder, opens a `DatabaseSync`, sets
    `busy_timeout=5000` *then* `journal_mode=WAL`, and runs `migrate()`. A
    setup failure closes the handle and rethrows.
  - `migrate(db)` takes `BEGIN IMMEDIATE` before reading `PRAGMA user_version`,
    applies each `migrations/NNN_*.sql` above it in numeric order (setting
    `user_version`), and commits. A fresh database with no
    `001_waitlist.sql` fails clearly. Rollback happens only for an active
    transaction it started; the original error is always rethrown.
  - `getDb()` opens `DATABASE_PATH` (default `data/rally.db`) on first call and
    caches it only on success, so a failed open is retried.
- **Domain** — `lib/waitlist.ts`: `CITIES`, `LEVELS`, `CITY_TIME_ZONE`, the
  `WaitlistState` union, `validate()` (trimmed email ≤254 chars matching
  `^[^\s@]+@[^\s@]+\.[^\s@]+$`; exact city and level allow-lists; raw values
  kept for redisplay), `join()` and `resultState()`. `join()` normalizes the
  email (trim, lower-case), and in one `BEGIN IMMEDIATE` transaction runs
  `INSERT … ON CONFLICT(email) DO NOTHING RETURNING created_at` (no read
  before write). A returned row means "joined" and the city's place comes from
  a `COUNT(*)` in the same transaction; otherwise the original row's city and
  `created_at` are returned and never changed. The SQL is exported as
  `INSERT_SQL`, `PLACE_SQL`, `EXISTING_SQL`.
- **Action** — `app/_sections/waitlist/actions.ts` `joinWaitlist(prev,
  formData)`: validate → `now()` (Foundation clock, outside the DB catch) →
  `join()` → `resultState()`. A duplicate shows the *stored* city and its join
  date formatted in that city's time zone. A database error (including
  `SQLITE_BUSY` after the 5 s busy timeout; no app retries) returns the error
  state with `errors.server` and the submitted values, and logs only
  `"waitlist join failed"` with the driver's error code.
- **Form** — `WaitlistForm.tsx` (client): one native
  `<form action={formAction} noValidate>`, so the no-JS post goes to the
  current page URL. The form is keyed on a revision advanced in the render
  that receives each new state, so React's form reset cannot wipe the values
  restored via `defaultValue`/`defaultChecked`. A `submittingRef` blocks a
  second submit before `pending` renders. The `role="status"` region
  (pending text, error summary) and the results `aria-live` region sit
  outside the keyed form and exist from the first render; focus never moves.
  Field errors are linked with `aria-invalid` and `aria-describedby`. The
  skill level is a native radio group styled as a segmented control; the radio
  that is the group's tab stop covers its whole segment, so its focus ring
  outlines the segment.
- **Section** — `Section.tsx` stays a static Server Component (no DB, clock or
  request read): intro, lead and perks beside the card, stacking at ≤768px.
- **Tracing** — `next.config.ts` adds
  `outputFileTracingIncludes: { '/*': ['./migrations/**/*.sql'] }`.

## Key files

| Area | Files |
|---|---|
| Schema | `migrations/001_waitlist.sql` |
| Data | `lib/db.ts`, `lib/waitlist.ts` |
| UI and action | `app/_sections/waitlist/{Section,WaitlistForm,Result}.tsx`, `app/_sections/waitlist/actions.ts` |
| Config | `next.config.ts` |
| Tests | `__tests__/waitlist.test.ts`, `e2e/waitlist.waitlist.spec.ts` |

## Configuration, data and deployment

- `DATABASE_PATH` — the SQLite file, default `data/rally.db` (git-ignored).
  `RALLY_NOW` drives `created_at` through `lib/clock.ts`.
- **Deployment assumption:** every process that writes sign-ups must use the
  same durable SQLite file on persistent, writable, SQLite-compatible storage,
  and its directory must be writable (WAL keeps `-wal` and `-shm` files beside
  it). `data/rally.db` is only the local default. Replicas on separate or
  ephemeral filesystems need a storage decision before launch.
- No new dependency; `node:sqlite` is built into Node 24.

## Usage and validation

```sh
npm run lint
npm test                    # includes the 20-worker concurrent insert test
npm run build
npm run e2e -- --project=waitlist   # after a build; see e2e/README.md
```
