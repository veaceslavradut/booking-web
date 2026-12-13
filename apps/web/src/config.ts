/** Build-time configuration from VITE_* environment variables (see .env.example). */
export const config = {
  graphqlUrl: import.meta.env.VITE_GRAPHQL_URL ?? '/graphql',
  currency: import.meta.env.VITE_CURRENCY ?? 'EUR',
} as const;
