export type GraphQLResponse<T> = {
  data?: T;
  errors?: Array<{ message: string }>;
};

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

  const body = await response.json() as GraphQLResponse<T>;
  if (!response.ok || body.errors?.length) {
    throw new Error(body.errors?.[0]?.message ?? `GraphQL request failed (${response.status})`);
  }
  if (!body.data) throw new Error('GraphQL response did not contain data');
  return body.data;
}
