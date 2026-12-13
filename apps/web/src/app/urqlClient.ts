import { getOperationName } from '@urql/core';
import { Client, cacheExchange, fetchExchange, mapExchange } from 'urql';

export interface UrqlClientOptions {
  url: string;
  /** Called when a request fails because the session expired. */
  onUnauthenticated: () => void;
}

/** Operations whose UNAUTHENTICATED error means "wrong credentials", not "session expired". */
const CREDENTIAL_OPERATIONS = new Set(['Login', 'Register']);

export function createUrqlClient({ url, onUnauthenticated }: UrqlClientOptions): Client {
  return new Client({
    // Absolute URL: fetch in tests (Node) cannot resolve relative ones.
    url: new URL(url, window.location.origin).toString(),
    // The session is an httpOnly cookie set by the BFF; the browser sends it automatically.
    fetchOptions: { credentials: 'include' },
    preferGetMethod: false,
    exchanges: [
      cacheExchange,
      mapExchange({
        onError(error, operation) {
          const name = getOperationName(operation.query);
          const expired = error.graphQLErrors.some(
            (entry) => entry.extensions.code === 'UNAUTHENTICATED',
          );
          if (expired && !(name && CREDENTIAL_OPERATIONS.has(name))) onUnauthenticated();
        },
      }),
      fetchExchange,
    ],
  });
}
