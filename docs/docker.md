# Docker

Two images and one Compose file run the SPA and the GraphQL BFF in containers. booking-api is
not built here: it runs from its own repository, either on the host or through its own
`compose.yaml` (option b below).

```mermaid
flowchart LR
  Browser -- "http://localhost:3000" --> Web
  subgraph booking-web [compose.yaml]
    Web["web (nginx)<br/>SPA + /graphql proxy"] -- "/graphql" --> BFF["bff (Node.js)"]
  end
  BFF -- "REST + Bearer JWT" --> API["booking-api"]
  API --> DB[(PostgreSQL)]
```

## Images

Both Dockerfiles build from the **repository root** (npm workspaces), so the build context is
`.`. `.dockerignore` keeps `node_modules`, build output, `.git`, docs and every `.env` file out
of the context.

### `apps/web/Dockerfile` (about 83 MB)

| Stage   | What it does                                                                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `build` | `node:26-alpine`. Installs only the web workspace (`npm ci`, cached), then `npm run build` into `apps/web/dist`.                                             |
| runtime | `nginxinc/nginx-unprivileged:1.29-alpine`: nginx as a **non-root** user on port **8080**, serving `dist` with the config from `apps/web/nginx/`. No Node.js. |

Build arguments (baked into the bundle at build time):

| Argument           | Default    | Notes                                                    |
| ------------------ | ---------- | -------------------------------------------------------- |
| `VITE_DEMO_MODE`   | `false`    | `true` builds the demo (MSW in the browser, no backend). |
| `VITE_GRAPHQL_URL` | `/graphql` | Same-origin path; nginx proxies it to the BFF.           |
| `VITE_CURRENCY`    | `EUR`      | Display currency.                                        |

Healthcheck: `GET /healthz` (answered by nginx itself).

```sh
docker build -f apps/web/Dockerfile -t booking-web .
docker build -f apps/web/Dockerfile --build-arg VITE_DEMO_MODE=true -t booking-web:demo .
```

### `apps/bff/Dockerfile` (about 278 MB)

| Stage       | What it does                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifests` | `node:26-alpine` with `package-lock.json` and every workspace `package.json`.                                                                |
| `build`     | Installs the BFF workspace with dev dependencies and compiles TypeScript to `dist/`.                                                         |
| `prod-deps` | `npm ci --omit=dev` for the BFF only.                                                                                                        |
| runtime     | `node:26-alpine` with production `node_modules` and `dist/`, running as user **`node`** (non-root). npm, npx, yarn and corepack are removed. |

`NODE_ENV=production`, `NODE_OPTIONS=--enable-source-maps` (stack traces point at TypeScript
lines), port **4000**, command `node --import ./dist/instrumentation.js dist/main.js` (the
preload starts OpenTelemetry only when an OTLP endpoint is set). Healthcheck: `GET /health`.
Configuration is the same as in development (see [bff.md](bff.md) and
`apps/bff/.env.example`).

```sh
docker build -f apps/bff/Dockerfile -t booking-bff .
```

## nginx in the web image

`apps/web/nginx/default.conf.template` is rendered by the nginx image's entrypoint at container
start.

- **Same-origin `/graphql` proxy.** The browser calls `/graphql` on the site's own origin and
  nginx forwards it to the BFF. The BFF's httpOnly session cookie is therefore first-party
  (`SameSite=Lax` works, no CORS in the browser); see
  [ADR 0001](adr/0001-session-cookie.md). nginx adds `X-Forwarded-For`, and Compose sets
  `TRUST_PROXY=true` on the BFF so it reads the client IP from it.
- **Client IP behind another proxy.** That IP is nginx's peer. When a load balancer or TLS
  terminator sits in front of the container, set `TRUSTED_PROXY_CIDRS` (comma-separated CIDRs)
  to its address range: `apps/web/nginx/30-real-ip.sh` then enables nginx's `real_ip` module, so
  the browser's IP reaches the BFF and booking-api's per-IP rate limits. Without it, every user
  shares the proxy's IP.
- **Only `BFF_URL` and `NGINX_LOCAL_RESOLVERS` are substituted** (`NGINX_ENVSUBST_FILTER`), so
  no other environment variable can clash with nginx's own `$variables`. `BFF_URL` must be
  `scheme://host:port` with no path.
- **`BFF_URL` resolved late.** `BFF_URL` (default `http://bff:4000`) is substituted when the
  container starts, and the host name is resolved **per request** (Docker's DNS, cached 10 s).
  nginx starts even when no BFF exists, so the demo image runs alone, and a restarted BFF with
  a new IP is found again.
- **SPA fallback.** Unknown paths (`/book`, `/my-bookings`, ...) return `index.html`; real files
  win.
- **Caching.** `/assets/*` (hashed names): `public, max-age=31536000, immutable`.
  `index.html` and `/mockServiceWorker.js`: `no-cache`, so a new deploy or a new mock backend is
  picked up at once.
- **Security headers** on every response (`apps/web/nginx/security-headers.conf`):
  `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Cross-Origin-Opener-Policy`, `Permissions-Policy`
  and a strict Content Security Policy (`default-src 'self'`, no inline scripts, no framing).
  gzip is on; `server_tokens` is off. HSTS is left to whatever terminates TLS.
- **Compose hardening.** `web`, `bff` and `demo` drop all Linux capabilities, set
  `no-new-privileges` and restart unless stopped.

## Run with Docker Compose

Copy `.env.example` to `.env` next to `compose.yaml` only if you need to change a default. Host
ports are bound to `127.0.0.1`.

### a) booking-api already running on the host

Start booking-api from its repository (`docker compose up`, port 8080), then:

```sh
docker compose up --build
```

Open http://localhost:3000. The BFF reaches booking-api at
`BOOKING_API_BASE_URL=http://host.docker.internal:8080`.

> **Linux:** booking-api's compose publishes 8080 on `127.0.0.1` only, so
> `host.docker.internal` (the Docker bridge gateway) may not reach it. Use option b, or point
> `BOOKING_API_BASE_URL` to an address the container can reach.

### b) Full stack: booking-web + booking-api, PostgreSQL and Mailpit

```sh
docker compose -f compose.yaml -f compose.backend.yaml up --build
```

`compose.backend.yaml` includes `../booking-api/compose.yaml` (set `BOOKING_API_DIR` in `.env`
if the checkout lives elsewhere) and points the BFF to `http://app:8080` on the shared network.
The BFF waits until booking-api is healthy.

| URL                   | What                              |
| --------------------- | --------------------------------- |
| http://localhost:3000 | The app                           |
| http://localhost:8025 | Mailpit inbox (booking e-mails)   |
| http://localhost:8080 | booking-api (Swagger UI, OpenAPI) |

Sign in with the accounts from booking-api's `demo` profile: `customer@booking.local` /
`Customer123!` or `admin@booking.local` / `Admin123!`. Payments use the fake provider, so no
Stripe keys are needed.

### c) Demo mode only

```sh
docker compose --profile demo up --build demo
```

Open http://localhost:3001. The demo image answers GraphQL in the browser
([demo-mode.md](demo-mode.md)); no BFF or booking-api is started.

### d) Observability: Jaeger traces and metrics

The `jaeger` service (`jaegertracing/jaeger:2.23.0`) belongs to the `observability` profile. Set
`OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4318` in `.env`, then add the profile to option a or b:

```sh
docker compose -f compose.yaml -f compose.backend.yaml --profile observability up --build
```

Jaeger UI: http://localhost:16686 (service `booking-bff`). Metrics stay internal (nginx does
not proxy `/metrics`):

```sh
docker compose exec bff wget -qO- http://127.0.0.1:4000/metrics
```

See [observability.md](observability.md).

### Stop

```sh
docker compose down                                          # option a
docker compose -f compose.yaml -f compose.backend.yaml down  # option b
docker compose --profile demo down                           # option c
docker compose -f compose.yaml -f compose.backend.yaml --profile observability down  # option d
```

Add `-v` to the option b command only to **wipe the backend database** (the `postgres-data`
volume).

## Variables

From `.env.example`; all are optional.

| Variable                      | Default                            | Used for                                                                                  |
| ----------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `WEB_PORT`                    | `3000`                             | Host port of the app.                                                                     |
| `DEMO_PORT`                   | `3001`                             | Host port of the demo image.                                                              |
| `BOOKING_API_BASE_URL`        | `http://host.docker.internal:8080` | booking-api as seen from the BFF container. Ignored with `compose.backend.yaml`.          |
| `BOOKING_API_DIR`             | `../booking-api`                   | booking-api checkout used by `compose.backend.yaml`.                                      |
| `BFF_ALLOWED_ORIGINS`         | `http://localhost:${WEB_PORT}`     | Browser origins allowed to call the BFF with the cookie. Must match the address you open. |
| `TRUSTED_PROXY_CIDRS`         | (empty)                            | Address range of a proxy in front of nginx; enables `real_ip` (see above).                |
| `SESSION_COOKIE_SECURE`       | `false`                            | `true` when the site is served over HTTPS (otherwise the cookie also travels over http).  |
| `LOG_LEVEL`                   | `info`                             | BFF log level (pino).                                                                     |
| `GRAPHIQL`                    | `false`                            | `true` enables GraphiQL on the BFF.                                                       |
| `METRICS_ENABLED`             | `true`                             | Prometheus metrics on the BFF's `GET /metrics` (internal, not proxied by nginx).          |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | (empty = tracing off)              | OTLP/HTTP collector for traces; `http://jaeger:4318` with the `observability` profile.    |
| `OTEL_SERVICE_NAME`           | `booking-bff`                      | Service name in traces.                                                                   |
| `JAEGER_UI_PORT`              | `16686`                            | Host port of the Jaeger UI (`observability` profile).                                     |
| `VITE_CURRENCY`               | `EUR`                              | Display currency, baked into the SPA at build time (rebuild after a change).              |
| `POSTGRES_PORT`               | `5432`                             | booking-api's compose: host port of PostgreSQL (option b).                                |
| `APP_PORT`                    | `8080`                             | booking-api's compose: host port of booking-api (option b).                               |

## Troubleshooting

- **`ports are not available ... 5432`** (seen on Windows with a local PostgreSQL): set
  `POSTGRES_PORT=15432` in `.env` and start again. The same applies to `APP_PORT` if 8080 is
  taken.
- **Different address or port:** `BFF_ALLOWED_ORIGINS` must match the origin you open in the
  browser exactly, e.g. `http://localhost:3000` (`127.0.0.1` is a different origin; update it
  when `WEB_PORT` changes). Each entry must be a plain `http(s)` origin with no `*`, path or
  trailing slash, or the BFF refuses to start (`docker compose logs bff`).
- **No session cookie behind HTTPS / on plain HTTP:** browsers drop `Secure` cookies on plain
  `http://`. Keep `SESSION_COOKIE_SECURE=false` locally; set it to `true` behind HTTPS.
- **GraphiQL:** uncomment the `ports` block of the `bff` service in `compose.yaml`
  (`127.0.0.1:4000:4000`), set `GRAPHIQL=true` in `.env`, and open
  http://localhost:4000/graphql. It does not work through port 3000: the CSP blocks the
  scripts GraphiQL loads from a CDN.
- **"Backend unavailable" errors (option a):** check that booking-api answers on
  http://localhost:8080 and read the BFF logs with `docker compose logs bff`.
