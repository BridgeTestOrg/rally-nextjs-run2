# RNL-5 — workaround and hand-off record

## Planned hand-off: comp-based visual fidelity (ticket criterion "Visual fidelity (full comps)", AC-1 finder part, AC-6 "finder region matches its place in comp 01")

- **Requirement.** Open the design comps (`rally-brief/design/comps/{desktop,phone}/01-page-full.png`
  finder region, and 08–11 at both viewports) and confirm the finder matches them at
  1280px and 390px with `RALLY_NOW=2026-11-17T17:40:00-07:00`. The PR should include the
  screenshots it compared.
- **Why it is not verified here.** The comps and `rally-brief/spec.md` / `styles.md` are
  not in version control and were not present in this worktree (`ls rally-brief`: no such
  file). This unattended run has no attachment-retrieval capability, so no comp could be
  opened. The comps are needed only to verify, not to implement, so this is a planned
  hand-off rather than a gap in the implementation.
- **What was delivered instead.** The plan's rendered-UI review ran locally against the
  built app (`next start`, `RALLY_NOW` pinned, `WEATHER_URL=http://127.0.0.1:9`, non-local
  requests blocked) at the design-system floor and the ticket's written comp values. It
  ran two cycles at 1280px, 390px and 320px, plus geometry checks at 320/390/520/768/1024/1025/1280px.
  Every row, count, status, badge, chip, empty-state and checked-control value the ticket
  lists for comps 08–11 is asserted in `e2e/finder.spec.ts`. That spec also attaches
  finder-region screenshots for comps 08–11 at 1280px and 390px to the Playwright report
  (test "finder screenshots for comps 08–11 at …"). No comp raster is embedded in the app.
- **Human step still owed (before the integration PR into the base branch merges).**
  Fetch the ten comps to their `rally-brief/design/comps/...` paths. Run
  `npm run build && npx playwright test e2e/finder.spec.ts --project=default`, open the
  HTML report, and compare the attached finder screenshots with comps 08–11 and with the
  finder region of comp 01 (desktop and phone). Attach the compared screenshots to the PR.
  Treat this criterion as **unverified** until that is done.

## Epic server

`epic-implementer epic-server turn acquire --ticket RNL-5 --head 271b7a2e8ad0d87e98cedf021c5af7f968822efc --wait 900`
returned `outcome: unavailable, cause: no_live_server (helper_not_running)` on the first
attempt and on the one retry. The rendered review therefore ran against a local
`next start` of the built app instead, as plan step 9 describes. No hand-off was needed
for it.

## Deviation to note for review (not a gap)

With JavaScript off, a Cache Components page streams the request-time finder body into a
hidden `<div hidden id="S:…">` at the end of `<body>`, and a script swaps it in. Without
scripts that swap never happens. `app/_sections/finder/Section.tsx` adds a `<noscript>`
style that reveals that segment and orders it after the finder heading. It is covered by
the "without JavaScript" test in `e2e/finder.spec.ts`. The style relies on React's
out-of-order streaming structure, a body-level hidden segment. Re-check it if React or
Next.js changes how postponed boundaries are delivered.
