import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { Client } from 'urql';
import { AppProviders } from '../app/AppProviders';
import { routes } from '../app/routes';
import type { UrqlClientOptions } from '../app/urqlClient';

interface RenderAppOptions {
  state?: unknown;
  createClient?: (options: UrqlClientOptions) => Client;
}

/** Renders the whole app (providers, layout, routes) at `path`, talking to MSW. */
export function renderApp(path = '/', { state, createClient }: RenderAppOptions = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [{ pathname: path, state }] });
  const user = userEvent.setup();
  const view = render(
    <AppProviders {...(createClient ? { createClient } : {})}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, router, user };
}
