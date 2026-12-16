import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { admin, customer, signInAs } from '../test/handlers';
import { renderApp } from '../test/renderApp';
import { AppLayout, type RouteHandle } from './AppLayout';
import { AppProviders } from './AppProviders';

interface LazyResult {
  Component: () => React.JSX.Element;
}

/** A lazy route module that arrives only when the test says so. */
function deferredModule() {
  let resolve: (value: LazyResult) => void = () => {
    throw new Error('lazy() was not called');
  };
  const promise = new Promise<LazyResult>((settle) => {
    resolve = settle;
  });
  return { load: () => promise, resolve };
}

function renderWithSlowBookPage() {
  const module = deferredModule();
  const handle: RouteHandle = { title: 'Book an appointment' };
  const routes: RouteObject[] = [
    {
      element: <AppLayout />,
      children: [
        { index: true, element: <h1>Home page</h1> },
        { path: 'book', lazy: module.load, handle },
      ],
    },
  ];
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  const user = userEvent.setup();
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { router, user, module };
}

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

describe('AppLayout with lazy routes', () => {
  it('keeps the current page and shows progress while the next page loads', async () => {
    const { router, user, module } = renderWithSlowBookPage();
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument();

    await user.click(await within(mainNav()).findByRole('link', { name: 'Book' }));

    expect(await screen.findByRole('progressbar', { name: 'Loading page' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');

    module.resolve({ Component: () => <h1>Book page</h1> });

    expect(await screen.findByRole('heading', { name: 'Book page' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Home page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/book');
  });

  it('sets the title from the lazy route handle once the page has loaded', async () => {
    const { user, module } = renderWithSlowBookPage();
    await screen.findByRole('heading', { name: 'Home page' });
    expect(document.title).toBe('Booking');

    await user.click(await within(mainNav()).findByRole('link', { name: 'Book' }));
    await screen.findByRole('progressbar', { name: 'Loading page' });
    expect(document.title).toBe('Booking');

    module.resolve({ Component: () => <h1>Book page</h1> });

    await screen.findByRole('heading', { name: 'Book page' });
    expect(document.title).toBe('Book an appointment · Booking');
  });
});

describe('document title on lazy app routes', () => {
  it('uses the handle of a lazy customer page opened by deep link', async () => {
    signInAs(customer);
    renderApp('/bookings');

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toBe('My bookings · Booking');
    });
  });

  it('uses the handle of a lazy page nested in the lazy admin layout', async () => {
    signInAs(admin);
    renderApp('/admin/services');

    expect(await screen.findByRole('heading', { name: /^Beard trim/ })).toBeInTheDocument();
    await waitFor(() => {
      expect(document.title).toBe('Services · Booking');
    });
  });
});
