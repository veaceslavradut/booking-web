/**
 * The booking-api JWT lives in an httpOnly cookie that only the BFF reads and writes,
 * so browser JavaScript (and any XSS) never sees the token. See docs/adr/0001-session-cookie.md.
 */
export interface SessionStore {
  getToken(): Promise<string | undefined>;
  start(token: string, expiresInSeconds: number): Promise<void>;
  clear(): Promise<void>;
}

/** Upper bound for the cookie lifetime, whatever booking-api reports for the token. */
const MAX_SESSION_SECONDS = 7 * 24 * 60 * 60;

export interface SessionCookieOptions {
  name: string;
  secure: boolean;
}

export function createCookieSession(request: Request, options: SessionCookieOptions): SessionStore {
  const store = request.cookieStore;
  if (!store) throw new Error('Cookie store is missing: register the useCookies() plugin');

  return {
    async getToken() {
      const cookie = await store.get(options.name);
      const value = cookie?.value;
      // A cleared cookie can arrive as an empty value.
      return value === '' ? undefined : value;
    },
    async start(token, expiresInSeconds) {
      if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
        throw new Error(`Invalid token lifetime from booking-api: ${String(expiresInSeconds)}`);
      }
      const lifetime = Math.min(expiresInSeconds, MAX_SESSION_SECONDS);
      await store.set({
        name: options.name,
        value: token,
        domain: null,
        path: '/',
        expires: Date.now() + lifetime * 1000,
        httpOnly: true,
        secure: options.secure,
        sameSite: 'lax',
      });
    },
    async clear() {
      await store.delete({ name: options.name, path: '/' });
    },
  };
}
