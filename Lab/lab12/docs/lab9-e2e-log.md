# Lab 9 — E2E steering log

## Setup
- Playwright lives at the workspace root (`playwright.config.ts`). It boots two
  `webServer`s and never reuses running ones:
  - `npm run e2e:server -w campushub-backend`: the Express app on a seeded in-memory MongoDB.
  - `npm run dev -w client -- --strictPort`: Vite on http://localhost:5173.
- I installed `@playwright/test` and Chromium by hand
  (`npm i -D @playwright/test && npx playwright install chromium`) instead of running
  the interactive `npm init playwright`.

## Feature file vs. the example
`e2e/scenarios/reservation.feature` uses the app's real wording, not the lab
example's:
- "Study Rooms" filter instead of "ROOM".
- "Booked Study Room 302 from …" instead of "Reservation Confirmed".
- The 409 text "This resource is already reserved for the selected time window."
  instead of "Resource unavailable for selected time". `client/AGENTS.md` requires that text.

Besides the two example scenarios, I added three: cancelling a booking, client-side
validation (end time before start time), and an unavailable resource.

## Resilience
The first headless run passed all 5 scenarios with no app changes. Every locator
resolved through semantics the client already had from Labs 5–7:
- `aria-labelledby` sections, which expose the regions "Campus Resources",
  "Book …" and "My Bookings".
- `role="group"` with `aria-label="Filter by type"` and `aria-pressed` on the filter buttons.
- `<label for>` on the `datetime-local` inputs, with `aria-describedby` and
  `aria-invalid` for inline errors.
- `role="status"` for the success message and `role="alert"` for errors.

Timing is handled with web-first assertions only, for example
`await expect(getByText('Loading resources…')).toBeHidden()` before interacting.
To check for flakiness I ran `npx playwright test --repeat-each=3`: 15/15 passed.
Each test cancels the reservations it created in `afterEach`, through the public API.
