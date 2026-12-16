# Deploy

## Live demo (Vercel or Netlify)

The live demo is the SPA built in **demo mode**: a static site where a Mock Service Worker answers
GraphQL in the browser ([demo-mode.md](demo-mode.md)). No server, database or credentials.

Both hosts are configured in the repository, so either one works without manual build settings:

| Setting      | [`vercel.json`](../vercel.json)            | [`netlify.toml`](../netlify.toml)         |
| ------------ | ------------------------------------------ | ----------------------------------------- |
| Install      | `npm ci`                                   | Netlify default (from the lockfile)       |
| Build        | `npm run build:demo`                       | `npm run build:demo`                      |
| Output       | `apps/web/dist`                            | `apps/web/dist`                           |
| SPA fallback | rewrite `/((?!assets/).*)` → `/index.html` | redirect `/*` → `/index.html`, status 200 |
| Node.js      | `engines.node` (`>=22`) in `package.json`  | `.nvmrc`                                  |

The SPA fallback does not shadow real files: both hosts serve an existing file (`/assets/*`,
`/mockServiceWorker.js`) before applying the rule. A missing file under `/assets/` (an old
chunk after a redeploy) gets a 404 instead of `index.html`, which would otherwise be cached as
an immutable script under that URL. Headers match the nginx image (see
[docker.md](docker.md)): `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
`Cross-Origin-Opener-Policy`, `Permissions-Policy`, a strict Content Security Policy, long-lived caching for `/assets/*` and
`no-cache` for `/mockServiceWorker.js`.

### Vercel

1. Sign in to Vercel and choose **Add New → Project**.
2. Import the GitHub repository `booking-web`.
3. Keep **Root Directory** as the repository root (not `apps/web`): the build uses npm
   workspaces.
4. Leave Framework Preset, build and output settings as they are; `vercel.json` sets them.
5. No environment variables are needed.
6. If the build complains about the Node.js version, set **Settings → Build and Deployment →
   Node.js Version** to 22 or newer.
7. Click **Deploy**.

### Netlify

1. Sign in to Netlify and choose **Add new site → Import an existing project**.
2. Connect GitHub and pick the `booking-web` repository.
3. Keep **Base directory** empty (repository root). Build command and publish directory come
   from `netlify.toml`.
4. No environment variables are needed. Node.js comes from `.nvmrc`.
5. Click **Deploy**.

### After the first deploy

1. Open the site, sign in with a demo account (`customer@booking.local` / `Customer123!`) and
   book a slot to check that the mock backend works.
2. Put the URL into the **Live demo** link at the top of [README.md](../README.md).

Every push to `main` then redeploys; pull requests get preview URLs on both hosts.

### What the demo is not

- **No real backend.** booking-api and the BFF are not involved; payments are always the fake
  provider and the assistant is the rule-based parser.
- **Data per browser.** Bookings, accounts and changes live in that browser's `localStorage`.
  Other visitors never see them, and "Reset demo data" in the "Demo mode" badge starts over.
- **Not a security boundary.** Roles are checked in the browser only.

## Full stack (optional)

To host the real app, run the Docker images on any VM (see [docker.md](docker.md)):

1. Run booking-api with its PostgreSQL. Its production configuration (JWT secret, Stripe keys,
   database, e-mail) is out of scope here; see the
   [booking-api repository](https://github.com/veaceslavradut/booking-api). Keep it off the
   public internet and set `SERVER_FORWARD_HEADERS_STRATEGY=native`
   ([backend notes](backend-notes.md)).
2. Run `web` and `bff` with `compose.yaml`, with `BOOKING_API_BASE_URL` pointing to booking-api.
3. Put an HTTPS reverse proxy (Caddy, Traefik, nginx, a cloud load balancer) in front of the
   `web` container only. The BFF stays internal behind the web container's `/graphql` proxy;
   keep its port private, as it also serves unauthenticated Prometheus metrics on `/metrics`
   ([observability.md](observability.md)).
4. In `.env` set:
   - `SESSION_COOKIE_SECURE=true`
   - `BFF_ALLOWED_ORIGINS=https://your-domain.example` (the public origin)
   - `TRUSTED_PROXY_CIDRS` = the reverse proxy's address range, so nginx and the BFF see the
     browser's IP rather than the proxy's (booking-api rate-limits per IP)
5. Let the reverse proxy send `Strict-Transport-Security`; the nginx image does not.

Compose binds host ports to `127.0.0.1`, so the reverse proxy must run on the same host (or
change the port binding deliberately).
