import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Same origin for the SPA and the BFF, so the httpOnly session cookie is first-party.
    proxy: { '/graphql': 'http://localhost:4000' },
  },
  preview: {
    port: 4173,
    proxy: { '/graphql': 'http://localhost:4000' },
  },
});
