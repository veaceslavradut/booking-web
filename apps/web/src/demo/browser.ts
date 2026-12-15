import { setupWorker } from 'msw/browser';
import { config } from '../config';
import { createDemoHandlers } from './handlers';
import { createStorageStore } from './store';

/** Feels like a nearby server: long enough for loading states to show, short enough to not annoy. */
const LATENCY_MS = 300;

/**
 * Starts the in-browser demo backend: a Service Worker answers the app's GraphQL requests, so
 * the SPA runs without the BFF and booking-api (e.g. as a static site).
 */
export async function startDemo(): Promise<void> {
  const worker = setupWorker(
    ...createDemoHandlers({
      store: createStorageStore(window.localStorage),
      url: new URL(config.graphqlUrl, window.location.origin).toString(),
      latencyMs: LATENCY_MS,
    }),
  );
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    onUnhandledFrame: 'bypass',
    quiet: true,
  });
}
