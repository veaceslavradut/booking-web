# GraphQL BFF

`apps/bff` is a Node.js GraphQL server (GraphQL Yoga) between the SPA and booking-api. It owns
the user session, maps booking-api's REST DTOs to a client-friendly schema and turns REST errors
into GraphQL errors with stable codes.

```mermaid
flowchart LR
  Browser -- "GraphQL + session cookie" --> Resolvers
  subgraph BFF [apps/bff]
    Resolvers["schema/resolvers"] --> Services["services"]
    Services --> Client["clients/bookingApi"]
  end
  Client -- "REST + Bearer JWT" --> API[booking-api]
```

## Layers

| Folder                    | Responsibility                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `src/schema/typeDefs.ts`  | The GraphQL schema (single source of truth).                                                             |
| `src/schema/resolvers/`   | Thin resolvers typed by graphql-codegen; they only call services.                                        |
| `src/services/`           | Use cases: id and paging validation, DTO → GraphQL model mapping, session handling.                      |
| `src/clients/bookingApi/` | Typed REST client (`openapi-fetch` over types generated from OpenAPI), RFC 7807 error parsing, timeouts. |
| `src/graphql/`            | Custom scalars and the error mapping (`maskError`).                                                      |
| `src/session.ts`          | httpOnly session cookie (see [ADR 0001](adr/0001-session-cookie.md)).                                    |
| `src/context.ts`          | Builds per-request services bound to the caller's token and IP.                                          |
| `src/config/env.ts`       | Environment validated with Zod; the process fails fast on bad config.                                    |
| `src/observability/`      | Prometheus metrics, GraphQL tracing plugin, OpenTelemetry setup ([observability.md](observability.md)).  |
| `src/instrumentation.ts`  | Preloaded with `node --import`; starts tracing only when an OTLP endpoint is set.                        |

Generated code (committed, checked in CI):

- `src/clients/generated/booking-api.ts`: `npm run generate:rest` from `openapi/booking-api.json`.
- `src/schema/generated/resolvers-types.ts`: `npm run generate:graphql` from `typeDefs.ts`.

## Error codes

Every error has `extensions.code`. Validation errors also carry `extensions.fieldErrors`
(`{ field: message }`) so forms can show them inline.

| `extensions.code`       | When                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `BAD_USER_INPUT`        | booking-api 400/422, or invalid ids/paging rejected by the BFF                       |
| `SIGN_IN_REQUIRED`      | `register` created the account but the automatic sign-in failed; show the login form |
| `UNAUTHENTICATED`       | 401: wrong credentials, missing or expired session (the cookie is cleared)           |
| `FORBIDDEN`             | 403: the role is not allowed                                                         |
| `NOT_FOUND`             | 404 on mutations (queries for a single item return `null`)                           |
| `CONFLICT`              | 409, e.g. a slot that was just taken                                                 |
| `TOO_MANY_REQUESTS`     | 429 from booking-api's rate limiter                                                  |
| `BACKEND_UNAVAILABLE`   | booking-api unreachable, timed out, 502 or 503                                       |
| `INTERNAL_SERVER_ERROR` | anything else; the message is masked and the error is logged                         |

Requests rejected before execution get GraphQL Yoga's own codes, e.g.
`GRAPHQL_VALIDATION_FAILED` for an invalid query and `BAD_REQUEST` for a query that does not parse.

## Scalars

| Scalar      | Format                                                                |
| ----------- | --------------------------------------------------------------------- |
| `Decimal`   | Money as a string with two fraction digits: `"30.00"`. Never a float. |
| `LocalTime` | `"HH:mm"` (booking-api sends `"HH:mm:ss"`).                           |
| `DateTime`  | ISO-8601 instant in UTC.                                              |
| `LocalDate` | Calendar date `"YYYY-MM-DD"`; real dates only (no `2026-02-30`).      |

## GraphQL ↔ REST

| GraphQL                                               | booking-api                                             | Status |
| ----------------------------------------------------- | ------------------------------------------------------- | ------ |
| `me`                                                  | `GET /api/users/me`                                     | done   |
| `login`, `register`, `logout`                         | `POST /api/auth/login`, `POST /api/auth/register`, —    | done   |
| `services`, `service`                                 | `GET /api/services`, `GET /api/services/{id}`           | done   |
| `createService`, `updateService`, `deactivateService` | `POST /api/services`, `PUT`/`DELETE /api/services/{id}` | done   |
| `staff`, `staffMember`                                | `GET /api/staff`, `GET /api/staff/{id}`                 | done   |
| `createStaff`, `updateStaff`, `deactivateStaff`       | `POST /api/staff`, `PUT`/`DELETE /api/staff/{id}`       | done   |
| `replaceWorkingHours`                                 | `PUT /api/staff/{id}/working-hours`                     | done   |
| `bookingCalendar`                                     | `GET /api/availability` (once, to learn the zone)       | done   |
| `availability`                                        | `GET /api/availability` (+ `GET /api/staff` for "any")  | done   |
| `booking`                                             | `GET /api/bookings/{id}`                                | done   |
| `myBookings`                                          | `GET /api/bookings/me`                                  | done   |
| `createBooking`                                       | `POST /api/bookings`                                    | done   |
| `cancelBooking`                                       | `POST /api/bookings/{id}/cancel`                        | done   |
| `myStaffSchedule`                                     | `GET /api/staff/me/bookings`                            | done   |
| `startCheckout`                                       | `POST /api/bookings/{id}/payment`                       | done   |
| `completeFakePayment`                                 | `POST /api/bookings/{id}/payment` + fake `complete`     | done   |
| `askAssistant`                                        | `POST /api/assistant/book`                              | done   |

`POST /api/payments/webhook` is for Stripe only and is not exposed.

### Booking and payment notes

- **Any specialist.** `availability` without `staffId` lists active staff (one page of 100),
  keeps those who provide the service and merges their slots, one per start time (the first
  staff member listed wins). A member who drops out meanwhile (400/404) is skipped; other errors
  fail the query.
- **Business calendar.** `availability.date` is a day of the salon's calendar, which can differ
  from the browser's. `bookingCalendar` returns the business zone and "today" in it, so the date
  picker never offers a day booking-api rejects. The zone is learned from an availability
  response (a probe for tomorrow in UTC, which is inside the booking window in every zone) and
  cached for an hour.
- **Fake payments.** With the FAKE provider booking-api's checkout URL is an API endpoint
  (`/api/payments/fake/{sessionId}/complete`), not a page. `startCheckout` returns
  `checkoutUrl: null` for it, and `completeFakePayment(bookingId)` takes the session id from that
  URL on the server and completes it, so the browser never handles it.
- **Stripe.** `checkoutUrl` is Stripe's hosted page; the SPA redirects there (https only).
  booking-api fixes the return URLs to its own static pages; see
  [backend-notes.md](backend-notes.md) request 5.

### Assistant notes

- **A mutation, not a query.** `askAssistant` may call a paid AI provider and is rate limited per
  user (`TOO_MANY_REQUESTS`), so clients must not cache or refetch it.
- **Partial answers.** booking-api's OpenAPI marks every interpretation field as required, but
  it sends `null` for what the request did not say or what is not in the catalog. The BFF maps
  those to null `service`/`staff`/`date`/`earliest`/`latest`; `message` then tells the customer
  what is missing and `suggestions` is empty.
- **Time zones.** The request is read in the business time zone ("after 6pm" means 6pm at the
  salon); `timeZone` only sets the offset of the suggested times. `interpretedBy` is `AI` when
  Claude read the request and `RULES` for booking-api's built-in parser.

## Observability

- **Metrics:** `GET /metrics` (Prometheus text format) with GraphQL operation latency, errors by
  `extensions.code`, booking-api call latency by path template, and Node.js process metrics. On
  by default; keep the BFF port private.
- **Tracing (optional):** OpenTelemetry over OTLP/HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set:
  incoming HTTP, one span per GraphQL operation, booking-api calls, W3C `traceparent`
  propagation and `trace_id`/`span_id` in log lines.

Details, the metrics list and a Jaeger walkthrough: [observability.md](observability.md).

## Configuration

See [`apps/bff/.env.example`](../apps/bff/.env.example). In development the BFF reads
`apps/bff/.env` if it exists; GraphiQL is available at `http://localhost:4000/graphql`.
Health check: `GET /health`.

| Variable                      | Default                 | Notes                                                                      |
| ----------------------------- | ----------------------- | -------------------------------------------------------------------------- |
| `NODE_ENV`                    | `development`           | `development`, `test` or `production`.                                     |
| `PORT`                        | `4000`                  | HTTP port (`/graphql`, `/health`, `/metrics`).                             |
| `BOOKING_API_BASE_URL`        | `http://localhost:8080` | booking-api base URL.                                                      |
| `BFF_ALLOWED_ORIGINS`         | `http://localhost:5173` | Comma-separated exact origins allowed to send the session cookie.          |
| `SESSION_COOKIE_NAME`         | `booking_session`       | Letters, digits, `_` or `-`.                                               |
| `SESSION_COOKIE_SECURE`       | `true` in production    | Keep `false` on plain `http://localhost`.                                  |
| `TRUST_PROXY`                 | `false`                 | `true` only behind a proxy that sets `X-Forwarded-For`.                    |
| `BACKEND_TIMEOUT_MS`          | `10000`                 | Timeout of each booking-api call.                                          |
| `LOG_LEVEL`                   | `info`                  | pino level.                                                                |
| `GRAPHIQL`                    | `true` outside prod     | GraphiQL on `/graphql`.                                                    |
| `METRICS_ENABLED`             | `true` outside prod     | Prometheus metrics on `GET /metrics` (no auth; keep the port private).     |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | (empty = tracing off)   | OTLP/HTTP collector, e.g. `http://localhost:4318`.                         |
| `OTEL_SERVICE_NAME`           | `booking-bff`           | Service name in traces.                                                    |
| `OTEL_SDK_DISABLED`           | (empty)                 | `true` turns tracing off. Other standard `OTEL_EXPORTER_OTLP_*` also work. |
