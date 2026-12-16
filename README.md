# Booking Web

Online booking for a small salon. Customers pick a service and a specialist, book a free slot
and pay with Stripe Checkout (or a fake provider when no Stripe keys are set). A smart assistant
turns free text like _"Haircut on Friday after 6pm with Anna"_ into bookable slots. Staff see
their week; admins manage services, staff and working hours. This repository is the React
frontend plus a GraphQL BFF for the Spring Boot
[booking-api](https://github.com/veaceslavradut/booking-api).

[![CI](https://github.com/veaceslavradut/booking-web/actions/workflows/ci.yml/badge.svg)](https://github.com/veaceslavradut/booking-web/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![GraphQL Yoga](https://img.shields.io/badge/GraphQL-Yoga-E10098?logo=graphql&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Playwright](https://img.shields.io/badge/tested%20with-Playwright-2EAD33?logo=playwright&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Live demo

**Live demo:** https://booking-web-bice-iota.vercel.app (Vercel, redeployed on every push to `main`)

| Role     | Email                    | Password       |
| -------- | ------------------------ | -------------- |
| Customer | `customer@booking.local` | `Customer123!` |
| Staff    | `anna@booking.local`     | `Staff123!`    |
| Admin    | `admin@booking.local`    | `Admin123!`    |

The demo runs fully in the browser: GraphQL is mocked by MSW, data lives in `localStorage`, and
"Reset demo data" in the **Demo mode** badge restores the sample data. These accounts exist only
in the demo data.

Backend: [veaceslavradut/booking-api](https://github.com/veaceslavradut/booking-api) (Spring
Boot, PostgreSQL, Stripe).

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home.png" alt="Landing page with the services list"><br><sub>Landing: services, duration and price</sub></td>
    <td width="50%"><img src="docs/screenshots/book.png" alt="Booking flow with free slots"><br><sub>Booking: service, specialist, date, free slots</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/assistant.png" alt="Smart assistant suggesting slots"><br><sub>Smart assistant: free text to bookable slots</sub></td>
    <td><img src="docs/screenshots/my-bookings.png" alt="My bookings with status badges"><br><sub>My bookings: upcoming and past, status, cancel</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/schedule.png" alt="Staff week schedule"><br><sub>Staff: week schedule</sub></td>
    <td><img src="docs/screenshots/admin-staff.png" alt="Admin staff and working hours editor"><br><sub>Admin: staff and working hours</sub></td>
  </tr>
</table>

## Features

**Customer**

- Browse services (name, duration, price) without signing in; register and log in.
- Book: service → specialist (or "any") → date → free slot → confirm.
- Pay with Stripe Checkout or the fake provider; success and cancel pages show the booking status.
- Smart assistant: describe the request in plain English, book a suggested slot in one click.
- My bookings: upcoming and past, status badges, cancel with a confirmation dialog.

**Staff**

- Personal week schedule with week navigation.

**Admin**

- Services CRUD.
- Staff management and a working hours editor.

**Everywhere**

- Role-based, guarded routes (Customer, Staff, Admin).
- Accessible: labelled fields, keyboard navigation, focus management, skip link.
- Responsive, mobile first.
- Loading, empty and error states on every page.
- Toasts for errors, plus backend validation errors shown inline on form fields.

## Architecture

```mermaid
flowchart LR
  subgraph Full["Full mode"]
    B["Browser<br/>React SPA"] -->|"GraphQL + httpOnly cookie"| N["nginx<br/>same origin, /graphql proxy"]
    N --> BFF["GraphQL BFF<br/>GraphQL Yoga, Node.js"]
    BFF -->|"REST + Bearer JWT"| API["booking-api<br/>Spring Boot"]
    API --> DB[("PostgreSQL")]
    API --> S["Stripe"]
  end
  subgraph Demo["Demo mode (no backend)"]
    D["Browser<br/>React SPA"] -->|GraphQL| W["MSW Service Worker<br/>seed data in localStorage"]
  end
```

Key decisions:

- **Session cookie, not a token in the browser.** The BFF stores booking-api's JWT in an httpOnly
  cookie; JavaScript never sees it ([ADR 0001](docs/adr/0001-session-cookie.md)).
- **Layered BFF.** Resolvers → services → a typed REST client (`openapi-fetch` over types
  generated from booking-api's OpenAPI with `openapi-typescript`). Resolvers never call `fetch`.
- **Consistent errors.** RFC 7807 ProblemDetail responses become GraphQL errors with
  `extensions.code`; validation errors carry `extensions.fieldErrors`, shown inline in forms.
- **Generated types end to end.** graphql-codegen types the BFF resolvers and the web documents;
  CI fails if generated code is out of date.
- **Faithful demo mode.** The MSW handlers mirror backend rules: 15-minute slot step, payment
  hold, 90-day booking horizon and a TypeScript port of the assistant parser.
- **Observability in the BFF.** Prometheus metrics on `/metrics` (GraphQL and booking-api
  latency, errors by code) with bounded labels, and optional OpenTelemetry tracing that follows
  a request from the BFF's HTTP entry through GraphQL to booking-api
  ([docs/observability.md](docs/observability.md)).
- **Route-level code splitting** with React Router lazy routes; a tab left open across a
  redeploy reloads once to the new version instead of failing on a missing chunk.

## Tech stack

| Area              | Tools                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web               | React 19, TypeScript (strict), Vite 7, React Router, urql, React Hook Form + Zod, date-fns, Radix Alert Dialog, CSS Modules                                        |
| BFF               | Node.js 22+, GraphQL Yoga, openapi-fetch, openapi-typescript, Zod (env), pino, prom-client (Prometheus), OpenTelemetry (OTLP)                                      |
| Shared            | `packages/graphql` (schema SDL), graphql-codegen (client preset, typescript-resolvers)                                                                             |
| Testing           | Vitest, React Testing Library, user-event, MSW, supertest, Playwright, `@vitest/coverage-v8`                                                                       |
| Tooling and infra | ESLint (typescript-eslint strict, react-hooks, jsx-a11y), Prettier, Husky + lint-staged, Docker (nginx, Node.js), Docker Compose, GitHub Actions, Vercel / Netlify |

## Quick start

Requirements: Node.js 22+ and npm. No credentials or paid services are needed.

### Demo mode (no backend)

```sh
npm i && npm run dev:demo
```

Open http://localhost:5173 and sign in with one of the [demo accounts](#live-demo).
`npm run build:demo` builds the static demo. See [docs/demo-mode.md](docs/demo-mode.md).

### Full mode (with booking-api)

1. Start booking-api from its repository: `docker compose up`. It listens on
   http://localhost:8080 with demo users `customer@booking.local` / `Customer123!` and
   `admin@booking.local` / `Admin123!`.
2. Start the BFF and the SPA together:

   ```sh
   npm install
   npm run dev
   ```

   SPA: http://localhost:5173 · GraphiQL: http://localhost:4000/graphql

In development Vite proxies `/graphql` to the BFF, so the session cookie stays first-party.
All settings are optional: copy `apps/bff/.env.example` to `apps/bff/.env` and
`apps/web/.env.example` to `apps/web/.env.local`.

| Variable                | Where | Default                 | Purpose                                       |
| ----------------------- | ----- | ----------------------- | --------------------------------------------- |
| `BOOKING_API_BASE_URL`  | BFF   | `http://localhost:8080` | booking-api URL                               |
| `PORT`                  | BFF   | `4000`                  | BFF port                                      |
| `BFF_ALLOWED_ORIGINS`   | BFF   | `http://localhost:5173` | Browser origins allowed to send the cookie    |
| `SESSION_COOKIE_SECURE` | BFF   | `true` in production    | `Secure` flag on the session cookie           |
| `LOG_LEVEL`             | BFF   | `info`                  | pino log level                                |
| `VITE_GRAPHQL_URL`      | Web   | `/graphql`              | GraphQL endpoint (same origin by default)     |
| `VITE_CURRENCY`         | Web   | `EUR`                   | Currency used to display prices               |
| `VITE_DEMO_MODE`        | Web   | `false`                 | Mock GraphQL in the browser (set by `*:demo`) |

The full list with comments is in the `.env.example` files. See [docs/bff.md](docs/bff.md).

### Docker

```sh
# web + BFF; booking-api already running on the host (port 8080)
docker compose up --build

# web + BFF + booking-api, PostgreSQL and Mailpit (booking-api checked out in ../booking-api)
docker compose -f compose.yaml -f compose.backend.yaml up --build

# demo mode only, no backend
docker compose --profile demo up --build demo

# full stack + Jaeger traces (set OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4318 in .env)
docker compose -f compose.yaml -f compose.backend.yaml --profile observability up --build
```

App: http://localhost:3000 (demo: http://localhost:3001, Jaeger: http://localhost:16686).
Optional settings: copy `.env.example` to `.env`. See [docs/docker.md](docs/docker.md).

### Deploy

The live demo is a static demo-mode build; `vercel.json` and `netlify.toml` are ready, so
importing the repository is enough. See [docs/deploy.md](docs/deploy.md).

## Scripts

| Command                 | What it does                                  |
| ----------------------- | --------------------------------------------- |
| `npm run dev`           | BFF + SPA in watch mode (needs booking-api)   |
| `npm run dev:demo`      | SPA in demo mode, no backend                  |
| `npm run build`         | Build all workspaces                          |
| `npm run build:demo`    | Build the static demo                         |
| `npm run lint`          | ESLint, zero warnings allowed                 |
| `npm run typecheck`     | `tsc -b` across the monorepo                  |
| `npm run test`          | Unit and component tests (Vitest)             |
| `npm run test:coverage` | Tests with coverage                           |
| `npm run e2e`           | Playwright smoke tests against the demo build |
| `npm run format:check`  | Prettier check                                |
| `npm run generate`      | Regenerate REST and GraphQL types             |

## Testing and quality

```sh
npm run lint
npm run typecheck
npm run test             # or: npm run test:coverage
npm run e2e
npm run screenshots -w @booking-web/e2e   # regenerate docs/screenshots
```

What is covered:

- **Web (Vitest + React Testing Library):** 400 tests in 34 files. Component tests for the
  booking flow, login and My bookings; unit tests for booking rules, working hours and the demo
  backend. GraphQL is mocked with MSW.
- **BFF (Vitest + supertest):** 180 tests in 14 files. Resolver and service tests with a stubbed
  REST client, plus the REST client, error mapping and session cookie.
- **End to end (Playwright, 3 flows against the demo build):** book and pay → booking appears in
  My bookings; book through the smart assistant; an admin adds a service that customers can book.
  See [docs/e2e.md](docs/e2e.md).

Quality gates:

- GitHub Actions on every push to `main` and every pull request:
  - `validate`: generated code up to date, format, lint, typecheck, tests with coverage, build.
  - `e2e`: Playwright against the demo build.
  - `docker`: builds the web, demo and BFF images and smoke-tests them (nothing is pushed).
- Strict TypeScript: no `any`, no `@ts-ignore`.
- ESLint with typescript-eslint `strictTypeChecked`, react-hooks and jsx-a11y `strict`; Prettier.
- Husky + lint-staged run ESLint and Prettier on staged files before each commit.

## Project structure

```text
apps/
  web/              React SPA (Vite)
    src/app/          layout, routing, providers, Demo mode badge
    src/features/     auth, catalog, booking, assistant, schedule, admin
    src/components/   shared UI (buttons, fields, dialogs, toasts, page states)
    src/demo/         demo mode: MSW handlers, seed data, availability, assistant parser
    src/gql/          generated typed GraphQL documents
  bff/              GraphQL BFF (Node.js, GraphQL Yoga)
    src/schema/       type definitions and resolvers
    src/services/     use cases and DTO → GraphQL mapping
    src/clients/      typed booking-api REST client + generated OpenAPI types
    src/observability/ Prometheus metrics, OpenTelemetry tracing
  e2e/              Playwright smoke tests and screenshot capture
packages/
  graphql/          shared GraphQL schema (generated from the BFF)
docs/               guides, ADRs, screenshots
```

## Documentation

- [docs/bff.md](docs/bff.md): GraphQL BFF layers, error codes, operations
- [docs/observability.md](docs/observability.md): Prometheus metrics, OpenTelemetry tracing, Jaeger
- [docs/demo-mode.md](docs/demo-mode.md): how the in-browser demo works
- [docs/docker.md](docs/docker.md): images, Compose, variables, troubleshooting
- [docs/deploy.md](docs/deploy.md): Vercel / Netlify demo and full-stack hosting
- [docs/e2e.md](docs/e2e.md): Playwright setup, fixed clock, screenshots
- [docs/backend-notes.md](docs/backend-notes.md): booking-api contract notes and open requests
- [docs/adr/0001-session-cookie.md](docs/adr/0001-session-cookie.md): ADR 0001, session cookie

## License

[MIT](LICENSE) © 2026 Veaceslav Radut

---

Built by Veaceslav Radut — Senior Java/TypeScript engineer.
