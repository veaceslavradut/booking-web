/** Build-time configuration from VITE_* environment variables (see .env.example). */
export const config = {
  graphqlUrl: import.meta.env.VITE_GRAPHQL_URL ?? '/graphql',
  currency: import.meta.env.VITE_CURRENCY ?? 'EUR',
  /** Answer GraphQL in the browser with mock data (MSW) instead of calling the BFF. */
  demoMode: import.meta.env.VITE_DEMO_MODE === 'true',
} as const;
