# Demo mode

In demo mode the SPA runs **without the BFF and booking-api**. A
[Mock Service Worker](https://mswjs.io/) in the browser answers every GraphQL request of the app
from seeded sample data. The result is a static site that can be deployed alone (Vercel,
Netlify, any static host) as a live demo, with no server, database or credentials.

A "Demo mode" badge in the header marks these builds.

## Run it

From the repository root:

| Command                                    | What it does                                                |
| ------------------------------------------ | ----------------------------------------------------------- |
| `npm run dev:demo`                         | Vite dev server in demo mode on http://localhost:5173       |
| `npm run build:demo`                       | Type-checks and builds the static demo into `apps/web/dist` |
| `npm run preview:demo -w @booking-web/web` | Serves the built demo on http://localhost:4173              |

The scripts set `VITE_DEMO_MODE=true` with `cross-env`, so they work on Windows, macOS and
Linux. You can also set `VITE_DEMO_MODE=true` in `apps/web/.env.local` (see
`apps/web/.env.example`).

To deploy, upload `apps/web/dist` from `npm run build:demo` to the static host. The app uses
client-side routing, so the host must serve `index.html` for unknown paths (SPA fallback /
rewrite rule).

## How it works

- **Opt-in at build time.** `apps/web/src/main.tsx` starts the demo backend only when
  `import.meta.env.VITE_DEMO_MODE === 'true'`. Vite replaces this value statically, so normal
  builds contain neither MSW nor the demo code and credentials.
- **Service Worker script.** `apps/web/vite.config.ts` adds the `msw({ mode: 'worker-only' })`
  plugin in demo mode only. It serves `mockServiceWorker.js` in dev and emits it into the build.
  Nothing generated is committed.
- **Handlers.** `apps/web/src/demo/handlers.ts` answers every GraphQL operation of the SPA (auth,
  catalog, booking, payments, schedule, admin, assistant) with the same rules and the same
  `extensions.code` / `extensions.fieldErrors` errors as the BFF. Each request has about 300 ms
  of artificial latency, so loading states are visible.
- **Seed data.** `apps/web/src/demo/seed.ts` mirrors booking-api's demo data
  (`db/demo/R__demo_data.sql`) and adds more services, a third specialist (Sofia Marin), an
  inactive staff member (Olga Rusu), and other customers' bookings from 14 days before to 14 days
  after today, so calendars do not look empty.
- **Availability.** `apps/web/src/demo/availability.ts` offers slots in 15-minute steps inside
  working hours, up to 90 days ahead. An unpaid booking holds its slot for 15 minutes. Opening the
  checkout works like booking-api's: the checkout page lives 31 minutes, is reused while at least
  5 minutes remain, and extends the hold until 5 minutes after it closes. An expired hold is
  cancelled and the slot is free again.
- **Assistant.** `apps/web/src/demo/assistant.ts` is a TypeScript port of booking-api's
  rule-based request parser. In the demo seed Anna works 12:00–20:00 on Thursdays and Fridays,
  so the example "Haircut on Friday after 6pm with Anna" finds slots; with booking-api's own demo
  data (Anna until 17:00) the same request finds none.
- **Persistence.** `apps/web/src/demo/store.ts` keeps all data, including the signed-in user, in
  `localStorage` (key `booking-web:demo:v2`). Data survives reloads and is shared between tabs.
  It is reseeded when it is missing, corrupt, or older than 7 days. If storage is disabled or
  full, changes last until the page is reloaded.
- **Start-up.** `apps/web/src/demo/browser.ts` registers the worker. If it fails to start, the
  app still renders and every page shows its error state.

## Differences from the real backend

| Topic     | Demo mode                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Time zone | The salon works in the **browser's** time zone, not booking-api's configured zone.                               |
| Payments  | Always the **fake** provider: a simulated checkout, no Stripe.                                                   |
| Data      | Per browser, in `localStorage`. Other visitors never see your changes.                                           |
| Session   | A user id stored with the demo data; no cookie, no JWT.                                                          |
| Assistant | Rule-based parser only, no AI model.                                                                             |
| Limits    | No rate limits on login or registration.                                                                         |
| Security  | Roles are checked as in the real app, but everything runs in the browser. It is a demo, not a security boundary. |

## Demo accounts

| Role     | Email                    | Password       |
| -------- | ------------------------ | -------------- |
| Customer | `customer@booking.local` | `Customer123!` |
| Staff    | `anna@booking.local`     | `Staff123!`    |
| Admin    | `admin@booking.local`    | `Admin123!`    |

The other specialists can sign in too: `mark@booking.local` and `sofia@booking.local`, both with
`Staff123!`. New customers can register; they live only in that browser. Accounts created in the demo
(sign-up, new staff members) store **no password**, because visitors may type a real one; they
accept any password when signing in. The seeded customers behind other people's bookings cannot
sign in.

The sign-in page has "Use Customer / Staff / Admin" buttons that fill in these accounts. The
"Demo mode" badge in the header lists them as well. These are public sample credentials that
exist only in the demo data; they are not real secrets.

## Reset the demo

Open the "Demo mode" badge in the header and click **Reset demo data**. This removes the stored
data, signs you out and reloads the app with a fresh seed. Clearing the site's storage in the
browser has the same effect.

## Adding a GraphQL operation

When the SPA gets a new query or mutation, add a handler for it, or demo mode breaks:
unhandled requests bypass the worker and go to the network, where a static host has no
`/graphql` endpoint, so the request fails.

1. Import the operation's typed document from the feature's `api` module in
   `apps/web/src/demo/handlers.ts`.
2. Add `api.query(...)` or `api.mutation(...)` to the matching group (`auth`, `catalog`, `admin`,
   `booking`, `assistant`) and answer through `respond(...)`. Pass `true` as the second argument
   when the handler changes data, so the state is saved.
3. Use the helpers for access checks and errors: `requireUser(context, ...roles)` and
   `fail(code, message, fieldErrors?)` with the same codes as the BFF (see [bff.md](bff.md)).
4. Return objects with `__typename` (the `typed(...)` helper and the `to*` mappers do this);
   urql's cache invalidates by type name.
5. If the data model changes shape, update `model.ts` and `seed.ts`, and bump the storage
   version (`DEMO_STORAGE_KEY` in `accounts.ts` and the version check in `store.ts`) so old
   browser data is replaced.
6. Add a test in `apps/web/src/demo/handlers.test.tsx` and, for a new user flow, a Playwright
   smoke test (see [e2e.md](e2e.md)).
