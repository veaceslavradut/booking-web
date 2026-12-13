import { afterEach, describe, expect, it, vi } from 'vitest';
import { backendRequest } from './rest.js';

afterEach(() => vi.unstubAllGlobals());

describe('backend REST adapter', () => {
  it('maps RFC 7807 errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 401,
            title: 'Unauthorized',
            detail: 'Invalid email or password',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(backendRequest('/api/auth/login', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password',
    });
  });

  it('returns JSON responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ accessToken: 'jwt' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(
      backendRequest<{ accessToken: string }>('/api/auth/login', { method: 'POST' }),
    ).resolves.toEqual({ accessToken: 'jwt' });
  });
});
