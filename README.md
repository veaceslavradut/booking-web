# booking-web

React and TypeScript frontend with a GraphQL BFF for the separate
[booking-api](https://github.com/veaceslavradut/booking-api) Spring Boot backend.

**Live demo:** TODO: add the Vercel/Netlify URL after the first deploy ([docs/deploy.md](docs/deploy.md)).
Demo accounts: `customer@booking.local` / `Customer123!`, `anna@booking.local` / `Staff123!`,
`admin@booking.local` / `Admin123!`.

> Work in progress. The full README (screenshots, architecture) comes at the end.

## Packages

- `apps/web`: Vite + React SPA (React Router, urql with generated typed documents, React Hook Form + Zod)
- `apps/bff`: GraphQL BFF (GraphQL Yoga) that talks to booking-api REST; see [docs/bff.md](docs/bff.md)
- `packages/graphql`: the GraphQL schema generated from the BFF, used by the web codegen

## Quick start (demo mode)

No backend needed: the SPA answers GraphQL in the browser with seeded sample data (MSW).

```sh
npm i && npm run dev:demo
```

Open http://localhost:5173 and sign in with `customer@booking.local` / `Customer123!`,
`anna@booking.local` / `Staff123!` or `admin@booking.local` / `Admin123!` (public demo accounts
that exist only in the sample data). `npm run build:demo` builds a static demo for
Vercel/Netlify. See [docs/demo-mode.md](docs/demo-mode.md).

## Development (full mode with booking-api)

1. Start booking-api (from its repository): `docker compose up`. It listens on
   `http://localhost:8080` with demo users `customer@booking.local` / `Customer123!` and
   `admin@booking.local` / `Admin123!`.
2. Start the BFF and the SPA together:

   ```sh
   npm install
   npm run dev
   ```

   SPA: http://localhost:5173 · GraphiQL: http://localhost:4000/graphql

Optional settings: copy `apps/bff/.env.example` to `apps/bff/.env` and `apps/web/.env.example`
to `apps/web/.env.local`. In development Vite proxies `/graphql` to the BFF, so the session
cookie stays first-party.

The session is an httpOnly cookie set by the BFF; the browser never sees the JWT
([ADR 0001](docs/adr/0001-session-cookie.md)).

## Docker

Images for the SPA (nginx, which also proxies `/graphql` to the BFF) and the BFF, run with
Docker Compose. Optional settings: copy `.env.example` to `.env`.

```sh
# web + BFF; booking-api already running on the host (port 8080)
docker compose up --build

# web + BFF + booking-api, PostgreSQL and Mailpit (booking-api checked out in ../booking-api)
docker compose -f compose.yaml -f compose.backend.yaml up --build

# demo mode only, no backend
docker compose --profile demo up --build demo
```

The app runs on http://localhost:3000 (demo: http://localhost:3001). See
[docs/docker.md](docs/docker.md) for the images, variables and troubleshooting.

## Deploy

The live demo is a static demo-mode build; `vercel.json` and `netlify.toml` are ready, so
importing the repository is enough. See [docs/deploy.md](docs/deploy.md), which also covers
hosting the full stack.

## Quality gates

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test           # or test:coverage
npm run build
npm run generate       # regenerate REST + GraphQL types (CI checks they are up to date)
```

End-to-end smoke tests (Playwright, against a demo-mode build):

```sh
npm run e2e
```

See [docs/e2e.md](docs/e2e.md) for the browser setup, the fixed clock and regenerating
screenshots.

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on pushes to `main` and on pull requests:
`validate` (generated code, format, lint, typecheck, tests with coverage, build), `e2e`
(Playwright against the demo build) and `docker` (builds the web, demo and BFF images and
smoke-tests that they start and serve; nothing is pushed).

No credentials or paid services are required for local development or tests.
