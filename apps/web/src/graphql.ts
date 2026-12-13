export interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

export class GraphQLRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>,
  accessToken?: string,
): Promise<T> {
  const response = await fetch('/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });

  const body = (await response.json()) as GraphQLResponse<T>;
  if (!response.ok || body.errors?.length) {
    throw new GraphQLRequestError(
      body.errors?.[0]?.message ?? `GraphQL request failed (${response.status})`,
      response.status,
    );
  }
  if (!body.data)
    throw new GraphQLRequestError('GraphQL response did not contain data', response.status);
  return body.data;
}
