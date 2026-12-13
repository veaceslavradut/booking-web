import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // graphql@16 ships CJS (index.js) and ESM (index.mjs). Node loads index.js for Yoga, while
    // Vite would pick index.mjs for our sources; two copies break `instanceof GraphQLError`.
    alias: [{ find: /^graphql$/, replacement: 'graphql/index.js' }],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/testing/**', 'src/**/generated/**', 'src/main.ts'],
      thresholds: {
        'src/services/**': { lines: 90, branches: 85, functions: 90, statements: 90 },
      },
    },
  },
});
