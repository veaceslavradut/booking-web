import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, data, RouterProvider, type RouteObject } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '../app/AppLayout';
import { AppProviders } from '../app/AppProviders';
import { RouteErrorPage } from './RouteErrorPage';

const CHUNK_ERROR = new TypeError(
  'Failed to fetch dynamically imported module: https://demo.test/assets/BookPage-old.js',
);

type LazyRoute = NonNullable<RouteObject['lazy']>;

/** Same shape as routes.tsx: AppLayout root, pathless child that owns the page error element. */
function renderShell(path: string, bookLazy: LazyRoute) {
  const routes: RouteObject[] = [
    {
      element: <AppLayout />,
      errorElement: <RouteErrorPage />,
      children: [
        {
          errorElement: <RouteErrorPage />,
          hydrateFallbackElement: <p>Loading page…</p>,
          children: [
            { index: true, element: <h1>Home page</h1> },
            { path: 'book', lazy: bookLazy },
          ],
        },
      ],
    },
  ];
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, user };
}

const rejectWith =
  (error: Error): LazyRoute =>
  () =>
    Promise.reject(error);

/** The page area, so assertions prove the error is inside the layout, not instead of it. */
const main = () => screen.getByRole('main');

describe('RouteErrorPage inside the app shell', () => {
  beforeEach(() => {
    // React and React Router report errors caught by an error element; keep the output clean.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks to reload when a deep-linked page chunk is gone after a redeploy', async () => {
    renderShell('/book', rejectWith(CHUNK_ERROR));

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByRole('heading', { name: 'A new version is available' }),
    ).toBeInTheDocument();
    expect(within(alert).getByText(/Reload to get the latest version/)).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(main()).toContainElement(alert);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('keeps the header when a chunk fails while navigating from another page', async () => {
    const { user, router } = renderShell('/', rejectWith(CHUNK_ERROR));
    await screen.findByRole('heading', { name: 'Home page' });

    const nav = screen.getByRole('navigation', { name: 'Main' });
    await user.click(await within(nav).findByRole('link', { name: 'Book' }));

    expect(
      await within(main()).findByRole('heading', { name: 'A new version is available' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Home page' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/book');
  });

  it('shows the generic error for any other page failure', async () => {
    renderShell('/book', rejectWith(new Error('Boom')));

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByRole('heading', { name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText('An unexpected error occurred. Reload the page to try again.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('A new version is available')).not.toBeInTheDocument();
    expect(main()).toContainElement(alert);
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('treats an unrelated TypeError as a generic error, not a new version', async () => {
    renderShell(
      '/book',
      rejectWith(new TypeError("Cannot read properties of undefined (reading 'id')")),
    );

    expect(
      await within(await screen.findByRole('main')).findByRole('heading', {
        name: 'Something went wrong',
      }),
    ).toBeInTheDocument();
  });

  it('shows the not found page for a 404 route error', async () => {
    renderShell('/book', () =>
      Promise.resolve({
        loader: () => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router's documented way to raise a route error response
          throw data(null, { status: 404 });
        },
        Component: () => <h1>Book page</h1>,
      }),
    );

    expect(
      await within(await screen.findByRole('main')).findByRole('heading', {
        name: 'Page not found',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Book page' })).not.toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});
