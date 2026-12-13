import { afterEach, describe, expect, it, vi } from 'vitest';
import { graphqlRequest } from './graphql';

afterEach(() => vi.unstubAllGlobals());

describe('GraphQL client', () => {
  it('returns selected data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { me: { id: '1', email: 'customer@booking.local' } },
          }),
          { status: 200 },
        ),
      ),
    );
    await expect(graphqlRequest<{ me: { id: string } }>('query Me { me { id } }')).resolves.toEqual(
      { me: { id: '1', email: 'customer@booking.local' } },
    );
  });
  it('surfaces GraphQL errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            errors: [{ message: 'Invalid email or password' }],
          }),
          { status: 200 },
        ),
      ),
    );
    await expect(
      graphqlRequest('mutation Login { login(input: {}) { accessToken } }'),
    ).rejects.toThrow('Invalid email or password');
  });
});
