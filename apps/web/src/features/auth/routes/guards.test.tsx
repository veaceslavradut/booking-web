import { screen, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { MeQuery } from '../api';
import { api, customer, signInAs } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';

describe('route guards', () => {
  it('sends guests from a protected page to sign-in', async () => {
    const { router } = renderApp('/admin');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    expect(router.state.location.state).toEqual({ from: '/admin' });
  });

  it('shows access denied for the wrong role', async () => {
    signInAs(customer);
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });

  it('sends a guest deep-linking to a lazy admin page to sign-in without an error screen', async () => {
    const { router } = renderApp('/admin/staff');

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: '/admin/staff' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('denies a customer deep-linking to a lazy admin page, inside the app shell', async () => {
    signInAs(customer);
    const { router } = renderApp('/admin/services');

    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/services');
    expect(screen.queryByRole('heading', { name: 'Services' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('lets users with the right role in', async () => {
    signInAs(customer);
    renderApp('/bookings');

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('offers a retry when the session check fails', async () => {
    let calls = 0;
    server.use(
      api.query(MeQuery, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({
              data: null,
              errors: [{ message: 'down', extensions: { code: 'BACKEND_UNAVAILABLE' } }],
            })
          : HttpResponse.json({ data: { me: customer } });
      }),
    );
    const { user } = renderApp('/bookings');

    expect(
      await screen.findByRole('heading', { name: 'We could not check your session' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('shows a not found page for unknown paths', async () => {
    renderApp('/nope');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
