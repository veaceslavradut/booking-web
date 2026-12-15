# End-to-end tests (Playwright)

`apps/e2e` holds Playwright smoke tests. They run against a **production build in demo mode**
(see [demo-mode.md](demo-mode.md)): MSW answers GraphQL in the browser, so neither the BFF nor
booking-api is needed.

## Smoke flows

`apps/e2e/tests/booking.spec.ts`:

1. A customer books a haircut, pays (simulated checkout) and finds it in "My bookings".
2. The smart assistant suggests times for a free-text request and books one in a click.
3. An admin adds a service that customers can then see and book.

## Run locally

```sh
npm install
npm run e2e                          # from the repository root (smoke tests only)
npm run e2e:ui -w @booking-web/e2e   # Playwright UI mode
```

`apps/e2e/playwright.config.ts` starts the app for you: it runs `build:demo` and serves the build
with `vite preview` on http://localhost:4180. Locally, a server already running on that port is
reused, so you can keep one open between runs:

```sh
npm run build:demo
npm run preview:demo -w @booking-web/web -- --port 4180 --strictPort
```

Rebuild after changing the app; a reused server keeps serving the old build.

### Browser: installed Chrome or Playwright Chromium

Locally the tests use the installed **Google Chrome** (`channel: 'chrome'`), which saves
downloading a browser. Without Chrome, install Playwright's Chromium:

```sh
npx playwright install chromium
```

and remove `channel: 'chrome'` from the `chromium` and `screenshots` projects in
`apps/e2e/playwright.config.ts` (or keep that change local).

## Fixed clock and time zone

Demo data and availability depend on "now" and on the browser's time zone. To keep tests
deterministic:

- Every test starts at **Tuesday 15 December 2026, 09:00 Europe/Chisinau**
  (`page.clock.setFixedTime` in `apps/e2e/tests/fixtures.ts`). The seed data is generated around
  this date.
- The browser context uses `timezoneId: 'Europe/Chisinau'` and `locale: 'en-GB'`, so dates and
  prices render the same on every machine.
- Each test gets a new browser context with empty `localStorage`, so it starts with fresh demo
  data.

Use the `test` and `signInAs` helpers from `fixtures.ts` in new specs.

## CI

The `e2e` job in `.github/workflows/ci.yml` runs on every push to `main` and on pull requests:

1. `npm ci`
2. `npx playwright install --with-deps chromium` (CI does not use the Chrome channel)
3. `npm run e2e`

In CI, `test.only` fails the run, failed tests are retried once, and a trace is recorded on the
retry. On failure, the HTML report is uploaded as the `playwright-report` artifact (kept 7 days).

## Screenshots

The README screenshots in `docs/screenshots/` are captured by the `screenshots` project
(`apps/e2e/tests/screenshots.spec.ts`), at 1280 × 800 with the same fixed clock:

```sh
npm run screenshots -w @booking-web/e2e
```

It writes `home.png`, `book.png`, `assistant.png`, `my-bookings.png`, `schedule.png` and
`admin-staff.png`. Regenerate after visible UI changes and review the images before committing.

`npm run e2e` runs only the `chromium` project (the smoke tests), so it never rewrites these
files.
