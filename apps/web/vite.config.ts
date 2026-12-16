import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { msw } from 'msw/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const demo =
    loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_').VITE_DEMO_MODE === 'true';
  return {
    // Demo mode serves (dev) or emits (build) MSW's Service Worker script.
    plugins: [react(), ...(demo ? [msw({ mode: 'worker-only' })] : [])],
    server: {
      port: 5173,
      // Same origin for the SPA and the BFF, so the httpOnly session cookie is first-party.
      proxy: { '/graphql': 'http://localhost:4000' },
    },
    build: {
      rollupOptions: {
        output: {
          // React and the router change less often than the app: a separately cached chunk.
          // TODO(vite 8): Rolldown replaces function-form manualChunks with advancedChunks.
          manualChunks(id) {
            return /[\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)
              ? 'react'
              : undefined;
          },
        },
      },
    },
    preview: {
      port: 4173,
      proxy: { '/graphql': 'http://localhost:4000' },
    },
  };
});
