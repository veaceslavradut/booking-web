# booking-web

React and TypeScript frontend with a GraphQL BFF for the separate `booking-api` Spring Boot backend.

## Packages

- `apps/web` — Vite React frontend
- `apps/bff` — GraphQL BFF
- `packages/shared-types` — shared TypeScript contracts

## Development

```sh
npm install
npm run dev
```

## Quality gates

```sh
npm run lint
npm run typecheck
npm run test
npm run build
```

No credentials or paid services are required for local scaffold or tests.
