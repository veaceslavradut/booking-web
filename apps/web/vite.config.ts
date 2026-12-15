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
    preview: {
      port: 4173,
      proxy: { '/graphql': 'http://localhost:4000' },
    },
  };
});
