# Booking Web — React + TypeScript frontend for booking-api (portfolio project)

## Goal

A production-quality frontend for the existing backend **booking-api**
(https://github.com/veaceslavradut/booking-api, Spring Boot). Together they form a
full-stack portfolio piece for Upwork. It must look like a real client project:
clean UI, strict TypeScript, tests, CI, a great README and a **live demo link**.

Owner: Veaceslav Radut (Senior Java/TypeScript engineer). Everything is in English
(code, comments, commits, README, UI texts).

## Architecture

Monorepo (npm workspaces):

```
booking-web/
  apps/web   – React SPA (Vite)
  apps/bff   – GraphQL BFF (Node.js) that talks to booking-api REST
  packages/graphql – shared schema + generated types (graphql-codegen)
```

- Browser → **BFF (GraphQL)** → **booking-api (REST + JWT)**.
- The BFF forwards the user's JWT (httpOnly cookie set by the BFF on login, or
  Authorization header — pick the cookie approach and document why) and maps REST DTOs
  to a clean GraphQL schema. Errors from the backend (RFC 7807 ProblemDetail) are mapped
  to GraphQL errors with `extensions.code`.
- Hexagonal-ish layering in the BFF: `schema/resolvers` → `services` → `clients/bookingApi`
  (typed REST client). Resolvers never call fetch directly.
- **Demo mode** (`VITE_DEMO_MODE=true`): the SPA uses MSW (Mock Service Worker) to mock the
  GraphQL API with realistic seed data, so the frontend can be deployed alone to
  Vercel/Netlify as a live demo without hosting the backend. Show a small "Demo mode" badge.

## Backend contract — DISCOVER, DON'T GUESS

The backend lives in a separate folder (the owner will tell you the path, e.g.
`../booking-api`). Before writing the BFF client:

1. Read its controllers/DTOs, or run it (`docker compose up`) and read the OpenAPI JSON
   at `/v3/api-docs` (Swagger UI at `/swagger-ui.html`).
2. Generate typed REST types from OpenAPI (`openapi-typescript`) into `apps/bff/src/clients/generated`.
   Expected endpoints (verify!): `POST /api/auth/register`, `POST /api/auth/login`,
   services CRUD + public list, staff & working hours CRUD, `GET /api/availability?serviceId&staffId&date`,
   bookings (create → PENDING_PAYMENT, cancel, my bookings, staff schedule),
   Stripe Checkout session for a booking + webhook, `POST /api/assistant/book` (free text → slots).
   Roles: ADMIN, STAFF, CUSTOMER. Do NOT modify the backend unless the owner agrees;
   if something is missing (e.g. CORS, an endpoint), write it down in `docs/backend-notes.md` and ask.

## Stack

- **web**: Vite, React 19, TypeScript (strict), React Router, Apollo Client or urql
  (+ graphql-codegen typed hooks), React Hook Form + Zod, CSS Modules (no UI kit
  that hides the work; a few headless primitives like Radix are OK), date-fns.
- **bff**: Node.js 22+, TypeScript strict, GraphQL Yoga (or Apollo Server), Zod for env,
  pino logging, OpenTelemetry tracing + Prometheus `/metrics` (basic, optional at runtime).
- Tests: Vitest + React Testing Library (web), Vitest + supertest (bff), MSW for mocks,
  Playwright for 2–3 end-to-end smoke flows (run against demo mode).
- Quality: ESLint (typescript-eslint strict, react-hooks, jsx-a11y), Prettier, Husky +
  lint-staged, `tsc --noEmit` in CI. SonarCloud optional (document how to enable).
- Docker: multi-stage images for web (nginx) and bff; `docker-compose.yml` that runs
  web + bff and points to booking-api (either its compose or an external URL).
- GitHub Actions: lint, typecheck, test, build, Playwright (demo mode).

## Screens (v1)

1. **Public**: landing with services list (name, duration, price), login, register.
2. **Booking flow (CUSTOMER)**: choose service → staff (or "any") → date → free slots
   → confirm → redirect to Stripe Checkout (or "fake payment" when the backend runs
   without Stripe keys) → success/cancel pages that show the booking status.
3. **Smart assistant**: text box "Haircut on Friday after 6pm with Anna" → shows
   suggested slots → one click to book.
4. **My bookings**: upcoming/past, status badges, cancel with confirmation dialog.
5. **Staff**: my schedule (week view, simple grid is fine).
6. **Admin**: services CRUD, staff + working hours editor.

- Role-based routing and guarded routes; nice empty/loading/error states everywhere.
- Responsive (mobile first), accessible (labels, keyboard, focus states, contrast),
  light theme with a clean, modern look; one accent color.

## Quality requirements

- No `any`, no `// @ts-ignore`. Generated types for GraphQL and REST.
- Components small and focused; data fetching in hooks; forms validated with Zod.
- Consistent error handling: user-friendly toast + inline form errors from backend validation.
- Config via env vars; `.env.example` files; NO secrets committed.
- Tests: unit tests for slot/date helpers and mappers; component tests for the booking
  flow, login and my-bookings; BFF resolver tests with mocked REST client;
  Playwright: login → book → see booking in "My bookings" (demo mode).
- Meaningful coverage (aim ≥ 70% on `apps/bff/src/services` and web `features/*/hooks`).

## README (this is what clients see)

- One-paragraph description, **Live demo** link (Vercel/Netlify) + demo credentials,
  link to the backend repo.
- Screenshots / short GIF of the booking flow (Playwright can capture them).
- Architecture diagram (Mermaid): Browser → BFF → booking-api → PostgreSQL/Stripe.
- Quick start: demo mode (`npm i && npm run dev:demo`) and full mode with the backend.
- Tech stack badges, CI badge, how to run tests.

## Subagents in .claude/agents (use them)

- `ts-reviewer` — after every feature, before committing; fix Critical/High findings.
- `test-writer` — after logic changes and when tests fail.
- `docs-writer` — after features that change setup/API, and at the end for the README.
  Official plugins (if installed): `context7` to check current APIs of React, Vite,
  GraphQL Yoga, Apollo/urql, MSW, Playwright instead of guessing from memory.

## Working rules for Claude Code

- Small steps; after each step run lint + typecheck + relevant tests and fix failures.
- Commit after each working step with conventional messages (feat:, fix:, test:, docs:, chore:).
  Do NOT push until the owner says so.
- Ask before adding paid services or anything that needs real credentials.
- Never commit secrets or `.env` files.
- On Windows: use cross-platform npm scripts (no bash-only syntax; use `cross-env`, `rimraf`).

## Suggested order

1. Monorepo skeleton, tooling (ESLint, Prettier, Husky, Vitest), CI, empty web + bff apps.
2. Read booking-api contract → generate REST types → BFF REST client + auth (login/register, cookie).
3. GraphQL schema + resolvers for services, staff, availability, bookings, assistant; codegen.
4. Web: layout, routing, auth pages, guarded routes.
5. Booking flow + Stripe/fake payment redirect + success/cancel pages.
6. My bookings, staff schedule, admin screens.
7. Smart assistant screen.
8. Demo mode with MSW + seed data; Playwright smoke tests; screenshots.
9. Docker + compose; deploy demo to Vercel/Netlify (owner does the account part).
10. README, diagrams, polish, final review with `ts-reviewer`.
