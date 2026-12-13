import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { LoginMutation, MeQuery } from '../features/auth/api';
import { api, GRAPHQL_URL, graphqlError } from '../test/handlers';
import { server } from '../test/server';
import { createUrqlClient } from './urqlClient';

describe('createUrqlClient', () => {
  it('sends requests to the absolute GraphQL URL', async () => {
    let seen: Request | undefined;
    server.use(
      api.query(MeQuery, ({ request }) => {
        seen = request;
        return HttpResponse.json({ data: { me: null } });
      }),
    );
    const client = createUrqlClient({ url: '/graphql', onUnauthenticated: vi.fn() });

    await client.query(MeQuery, {}).toPromise();

    expect(seen?.url).toBe(GRAPHQL_URL);
  });

  it('reports UNAUTHENTICATED errors as an expired session', async () => {
    server.use(api.query(MeQuery, () => graphqlError('UNAUTHENTICATED', 'expired')));
    const onUnauthenticated = vi.fn();
    const client = createUrqlClient({ url: '/graphql', onUnauthenticated });

    await client.query(MeQuery, {}).toPromise();

    expect(onUnauthenticated).toHaveBeenCalledOnce();
  });

  it('does not treat a failed login as an expired session', async () => {
    server.use(
      api.mutation(LoginMutation, () =>
        graphqlError('UNAUTHENTICATED', 'Invalid email or password'),
      ),
    );
    const onUnauthenticated = vi.fn();
    const client = createUrqlClient({ url: '/graphql', onUnauthenticated });

    await client.mutation(LoginMutation, { input: { email: 'a@b.c', password: 'x' } }).toPromise();

    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  it('ignores other errors', async () => {
    server.use(api.query(MeQuery, () => graphqlError('BACKEND_UNAVAILABLE', 'down')));
    const onUnauthenticated = vi.fn();
    const client = createUrqlClient({ url: '/graphql', onUnauthenticated });

    await client.query(MeQuery, {}).toPromise();

    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});
