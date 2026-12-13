import { afterEach, describe, expect, it, vi } from 'vitest';
import { GraphQLRequestError, graphqlRequest } from './graphql';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('graphqlRequest', () => {
  it('posts the operation with the session cookie and no Authorization header', async () => {
    const fetchMock = stubFetch({ data: { me: { id: '1' } } });

    await expect(graphqlRequest('query Me { me { id } }', { a: 1 })).resolves.toEqual({
      me: { id: '1' },
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/graphql');
    expect(init?.credentials).toBe('include');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
    expect(JSON.parse(init?.body as string)).toEqual({
      query: 'query Me { me { id } }',
      variables: { a: 1 },
    });
  });

  it('exposes extensions.code and field errors', async () => {
    stubFetch({
      data: null,
      errors: [
        {
          message: 'Request validation failed',
          extensions: { code: 'BAD_USER_INPUT', fieldErrors: { password: 'must not be blank' } },
        },
      ],
    });

    const error = await graphqlRequest('mutation { login }').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(GraphQLRequestError);
    expect(error).toMatchObject({
      message: 'Request validation failed',
      code: 'BAD_USER_INPUT',
      fieldErrors: { password: 'must not be blank' },
    });
  });

  it('reports non-JSON responses as network errors', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('Bad gateway', { status: 502 })));

    await expect(graphqlRequest('{ me { id } }')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
