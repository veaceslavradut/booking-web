import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // graphql@16 ships CJS and ESM builds; MSW loads one through Node, our code the other.
    // Pin both to the same file so `instanceof GraphQLError` checks agree.
    alias: [{ find: /^graphql$/, replacement: 'graphql/index.js' }],
  },
  test: {
    environment: 'jsdom',
    // Dates are formatted in the local zone; pin it so expectations hold on every machine.
    env: { TZ: 'UTC' },
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/gql/**', 'src/main.tsx'],
      thresholds: {
        'src/features/*/hooks/**': { lines: 70, branches: 70, functions: 70, statements: 70 },
      },
    },
  },
});
