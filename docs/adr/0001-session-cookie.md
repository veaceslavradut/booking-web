# ADR 0001: Keep the booking-api JWT in an httpOnly cookie owned by the BFF

- Status: accepted
- Date: 2026-12-13

## Context

booking-api issues a stateless JWT (`POST /api/auth/login` → `accessToken`, `expiresIn`) and
expects it as `Authorization: Bearer …`. The browser never talks to booking-api directly; every
request goes through the GraphQL BFF. The token has to live somewhere between requests.

Options considered:

1. **Token in `localStorage`**, sent by the SPA as an `Authorization` header to the BFF, which
   forwards it. Simple, but any XSS can read and exfiltrate the token, and it stays valid
   until it expires.
2. **Token in memory only.** Safe from XSS theft, but the session is lost on every reload.
3. **httpOnly cookie set by the BFF.** The BFF stores the JWT in a cookie that JavaScript cannot
   read and adds the `Authorization` header itself when it calls booking-api.

## Decision

Option 3. The `login` and `register` mutations return the user, never the token, and respond
with:

```
Set-Cookie: booking_session=<jwt>; Path=/; Expires=<now + expiresIn>; HttpOnly; SameSite=Lax; Secure
```

- `Secure` is on by default when `NODE_ENV=production` (`SESSION_COOKIE_SECURE` overrides it;
  browsers drop Secure cookies on plain `http://localhost`).
- The cookie expires with the JWT, so the browser drops it at the same moment booking-api would
  start rejecting it.
- When booking-api answers 401 to a request that carried the cookie, the BFF clears the cookie
  in the same response, so the SPA does not keep sending a dead token. `me` then returns `null`.
- booking-api rejects a stale token even on public endpoints. So `login` and `register` never
  send the cookie token (a failed login also cannot end a valid session), and public catalog
  reads are retried once without the token after the cookie has been cleared.
- `logout` clears the cookie. booking-api JWTs are stateless and have no revocation endpoint, so
  a stolen token stays valid until it expires; the short lifetime limits the damage.

## CSRF

A cookie is sent automatically, so the BFF has to make sure a request comes from our SPA:

- `SameSite=Lax`: browsers do not attach the cookie to cross-site POSTs, which is the only way
  GraphQL mutations are sent.
- **CSRF prevention plugin** (`@graphql-yoga/plugin-csrf-prevention`): requests that a browser
  can send cross-site without a CORS preflight (GET, `text/plain`, form posts) are rejected
  with 403 unless they carry the `x-graphql-yoga-csrf` header. The SPA sends JSON POSTs, which
  always trigger a preflight, so it needs no extra header.
- **CORS** allows credentials only for the origins in `BFF_ALLOWED_ORIGINS`.

## Consequences

- The SPA and the BFF must share a site (same origin through the Vite proxy in development, or
  the same parent domain in production). A BFF on an unrelated domain would need
  `SameSite=None; Secure`, which weakens the CSRF protection above.
- The BFF is no longer a pure pass-through: it owns the session. Tests in
  `apps/bff/src/app.test.ts` cover the cookie flags, forwarding, clearing on 401, logout, CSRF
  and CORS.
- Rate limiting: booking-api limits login attempts per client IP. Behind the BFF every request
  would come from the BFF's IP, so the BFF forwards the browser IP in `X-Forwarded-For`
  (see [backend notes](../backend-notes.md)).
