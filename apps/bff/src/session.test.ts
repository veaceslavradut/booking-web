import type { CookieListItem } from '@whatwg-node/cookie-store';
import { describe, expect, it, vi } from 'vitest';
import { createCookieSession } from './session.js';

function requestWithStore(value?: string) {
  const store = {
    get: vi.fn(() => Promise.resolve(value === undefined ? undefined : { name: 's', value })),
    set: vi.fn<(init: CookieListItem) => Promise<void>>(() => Promise.resolve()),
    delete: vi.fn(() => Promise.resolve()),
  };
  const request = Object.assign(new Request('http://bff.test/graphql'), { cookieStore: store });
  return { request, store };
}

const options = { name: 's', secure: true };

describe('cookie session', () => {
  it('treats an empty cookie as no session', async () => {
    const { request } = requestWithStore('');
    await expect(createCookieSession(request, options).getToken()).resolves.toBeUndefined();
  });

  it('caps the cookie lifetime at seven days', async () => {
    const { request, store } = requestWithStore();
    const before = Date.now();

    await createCookieSession(request, options).start('jwt', 365 * 24 * 3600);

    const expires = Number(store.set.mock.calls[0]?.[0].expires);
    expect(expires - before).toBeLessThanOrEqual(7 * 24 * 3600 * 1000 + 1000);
    expect(store.set.mock.calls[0]?.[0]).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
  });

  it.each([0, -1, Number.NaN])('rejects the token lifetime %j', async (seconds) => {
    const { request, store } = requestWithStore();

    await expect(createCookieSession(request, options).start('jwt', seconds)).rejects.toThrow(
      /Invalid token lifetime/,
    );
    expect(store.set).not.toHaveBeenCalled();
  });

  it('fails clearly without the cookies plugin', () => {
    expect(() => createCookieSession(new Request('http://bff.test'), options)).toThrow(
      /useCookies/,
    );
  });
});
