# Backend integration notes

Findings about [booking-api](https://github.com/veaceslavradut/booking-api) that matter to the
BFF. The backend is not changed from this repository; items under "Requests for booking-api"
need the owner's agreement.

## Contract source

- The BFF is typed from a committed snapshot of the live OpenAPI document:
  `apps/bff/openapi/booking-api.json` (19 paths).
- Refresh it with booking-api running: `npm run openapi:pull -w @booking-web/bff`, then
  `npm run generate`. CI fails if the generated files are out of date with the snapshot.
- Local stack: booking-api's `docker compose up` on `http://localhost:8080` (PostgreSQL on host
  port `15432`, because a local PostgreSQL already uses `5432`). The demo profile seeds
  `admin@booking.local` / `Admin123!` and `customer@booking.local` / `Customer123!` and uses the
  fake payment provider, so no Stripe keys are needed.

## Running booking-api with booking-web's Compose

See [docker.md](docker.md). What booking-web assumes about booking-api's `compose.yaml`:

- The API service is called `app`, listens on 8080 and its image has a healthcheck (`HEALTHCHECK` in its Dockerfile); `compose.backend.yaml`
  includes the file and points the BFF to `http://app:8080`.
- All host ports are bound to `127.0.0.1` (8080, PostgreSQL `POSTGRES_PORT`, Mailpit 1025/8025).
  On Linux the BFF container therefore may not reach a host-run booking-api through
  `host.docker.internal`; use the `compose.backend.yaml` overlay instead.
- Its compose defaults `SERVER_FORWARD_HEADERS_STRATEGY` to `none`. For per-client rate limits
  behind the BFF, set it to `native` (see below).

## Behaviour the BFF relies on

- A request with an invalid or expired bearer token gets 401 even on `permitAll` endpoints
  (login, public catalog), because the JWT filter runs first. The BFF works around it (see
  [ADR 0001](adr/0001-session-cookie.md)).
- Errors are RFC 7807 problem details. Bean validation failures (400) add an `errors` object
  mapping field name to message; the BFF passes it on as `extensions.fieldErrors`.
- `GET /api/services?includeInactive=true` and `GET /api/staff?includeInactive=true` answer 401
  for anonymous callers rather than ignoring the flag.
- Unknown ids answer 404; the BFF turns that into `null` for `service(id)` and `staffMember(id)`.
- Prices are `BigDecimal` serialized as JSON numbers (`15.00` arrives as `15`); the BFF exposes
  them as two-decimal strings (`Decimal` scalar).
- Times of day are `LocalTime` strings with seconds (`"09:00:00"`); the BFF exposes `"HH:mm"`.
- The Stripe webhook (`POST /api/payments/webhook`) is called by Stripe directly and is not
  exposed through the BFF. `POST /api/payments/fake/{sessionId}/complete` exists only for the
  fake provider.
- Assistant AI calls are paid; booking-api falls back to a rule-based parser without credentials.

## Copies of backend behaviour in demo mode

Demo mode ([demo-mode.md](demo-mode.md)) replaces the BFF and booking-api with an in-browser
mock, which copies some backend behaviour by hand. When booking-api changes these, update the
copies in `apps/web/src/demo/`:

- Seed data: `seed.ts` mirrors `db/demo/R__demo_data.sql` (plus extra demo-only data; Anna's
  Thursday/Friday 12:00–20:00 shift is demo-only, for the assistant's example request).
- Checkout: 31-minute checkout pages, reused while 5 minutes remain, hold extended 5 minutes past
  them (`PaymentService`).
- Availability rules: 15-minute slot step, 15-minute payment hold, 90-day booking horizon
  (`model.ts`, `availability.ts`).
- Assistant: `assistant.ts` ports the core of `RuleBasedIntentParser` and `AssistantService`.
- Error codes and messages follow the BFF's mapping of booking-api errors.

## Deployment requirement: client IP behind the BFF

booking-api rate-limits login and registration per client IP (`AUTH_REQUESTS_PER_MINUTE`,
default 20) using `getRemoteAddr()`. Behind the BFF every request comes from the BFF's address,
so all users would share one bucket. The BFF sends the browser IP in `X-Forwarded-For`; for
booking-api to use it, run it with:

```
SERVER_FORWARD_HEADERS_STRATEGY=native
```

This is configuration only (documented in booking-api's `application.yml`). booking-api must
then not be reachable directly from the internet, or clients could spoof the header. If the BFF
itself runs behind a reverse proxy, set `TRUST_PROXY=true` on the BFF; it then uses the
rightmost `X-Forwarded-For` entry (the one the proxy appended), not the client-supplied ones.

## Requests for booking-api (not done; need the owner's agreement)

1. **Mark required response properties in OpenAPI.** No response schema has a `required` list,
   so generators make every field optional. The BFF works around it with
   `--properties-required-by-default`; nullable fields such as `ServiceOfferingResponse.description`
   would then need `nullable: true`. Fix: `@Schema(requiredMode = REQUIRED)` on record
   components, or a springdoc `OpenApiCustomizer` that marks non-null record components as required.
2. **Error response schemas.** `POST /api/auth/login` documents 401 and 429 with the
   `AuthResponse` schema, but the body is a `ProblemDetail`. Declaring `ProblemDetail` for error
   responses would make generated error types correct.
3. **Validation runs before authorization** on some endpoints: a CUSTOMER posting an empty body
   to `POST /api/services` gets 400 with field errors instead of 403. Minor, but it reveals the
   request shape to callers without permission.
4. **Password length differs between register and login.** `RegisterRequest.password` has
   `minLength: 8` and no upper bound, while `LoginRequest.password` has `maxLength: 72` (the
   BCrypt input limit). A user could register with a longer password and then never sign in. The
   web app limits both forms to 72 characters; the backend should add `@Size(max = 72)` to the
   register DTO as well.
5. **Configurable Stripe return URLs.** `StripePaymentGateway` sets the success and cancel URLs to
   `{PUBLIC_BASE_URL}/payment/success.html?booking={id}` and `.../payment/cancelled.html?booking={id}`,
   which are static pages served by booking-api. With the SPA in front, customers should return to
   the SPA, which already has `/payment/success?booking={id}` and `/payment/cancelled?booking={id}`
   (they show the booking's real status and wait for the webhook). Proposed fix: two optional
   settings, e.g. `PAYMENT_SUCCESS_URL` and `PAYMENT_CANCEL_URL` with a `{bookingId}` placeholder,
   defaulting to today's static pages. `PUBLIC_BASE_URL` cannot simply point to the SPA, because it
   also builds the fake provider's API link. Until then, Stripe mode ends on booking-api's page and
   the customer opens "My bookings" in the SPA themselves. The fake provider is not affected.
6. **A staff member's own profile.** A STAFF user can list their bookings
   (`GET /api/staff/me/bookings`) but cannot find their own staff record: `StaffResponse` has no
   `userId` and there is no `GET /api/staff/me`. The schedule page therefore shows bookings only, not
   the working hours behind them. Proposed fix: `GET /api/staff/me` returning `StaffResponse`
   (services and working hours) for the caller, 404 when the account has no staff profile.
