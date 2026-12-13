interface GraphQLErrorPayload {
  message: string;
  extensions?: { code?: string; fieldErrors?: Record<string, string> };
}

export interface GraphQLResponse<T> {
  data?: T | null;
  errors?: GraphQLErrorPayload[];
}

export class GraphQLRequestError extends Error {
  override readonly name = 'GraphQLRequestError';

  constructor(
    message: string,
    /** `extensions.code` from the BFF, e.g. UNAUTHENTICATED or BAD_USER_INPUT. */
    readonly code: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

/**
 * Sends a GraphQL operation to the BFF. The session lives in an httpOnly cookie,
 * so the browser attaches it automatically and this code never sees a token.
 */
export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const response = await fetch('/graphql', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });

  let body: GraphQLResponse<T>;
  try {
    body = (await response.json()) as GraphQLResponse<T>;
  } catch {
    throw new GraphQLRequestError(`GraphQL request failed (${response.status})`, 'NETWORK_ERROR');
  }

  const [firstError] = body.errors ?? [];
  if (firstError) {
    throw new GraphQLRequestError(
      firstError.message,
      firstError.extensions?.code ?? 'INTERNAL_SERVER_ERROR',
      firstError.extensions?.fieldErrors,
    );
  }
  if (!response.ok || !body.data) {
    throw new GraphQLRequestError(`GraphQL request failed (${response.status})`, 'NETWORK_ERROR');
  }
  return body.data;
}
