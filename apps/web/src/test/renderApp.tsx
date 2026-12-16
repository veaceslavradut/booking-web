import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, parsePath, RouterProvider } from 'react-router';
import { beforeAll } from 'vitest';
import type { Client } from 'urql';
import { AppProviders } from '../app/AppProviders';
import { lazyPages, routes } from '../app/routes';
import type { UrqlClientOptions } from '../app/urqlClient';

// Load (and let Vite transform) every code-split page once per test file, before the first
// test: otherwise that test pays for it inside its findBy/waitFor timeouts.
beforeAll(async () => {
  await Promise.all(Object.values(lazyPages).map((load) => load()));
}, 30_000);

interface RenderAppOptions {
  state?: unknown;
  createClient?: (options: UrqlClientOptions) => Client;
}

/** Renders the whole app (providers, layout, routes) at `path` (may include ?query), talking to MSW. */
export function renderApp(path = '/', { state, createClient }: RenderAppOptions = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [{ ...parsePath(path), state }] });
  const user = userEvent.setup();
  const view = render(
    <AppProviders {...(createClient ? { createClient } : {})}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, router, user };
}
