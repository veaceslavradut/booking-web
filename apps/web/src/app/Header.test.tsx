import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LogoutMutation } from '../features/auth/api';
import { admin, api, customer, graphqlError, mockSession, signInAs } from '../test/handlers';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';
import { createUrqlClient } from './urqlClient';

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

describe('Header', () => {
  it('offers sign-in and registration to guests', async () => {
    renderApp('/');

    const banner = screen.getByRole('banner');
    expect(await within(banner).findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'Register' })).toBeInTheDocument();
    expect(
      within(mainNav())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Services', 'Book']);
  });

  it('shows the links of the signed-in role', async () => {
    signInAs(customer);
    renderApp('/');

    expect(await screen.findByText('Demo Customer')).toBeInTheDocument();
    expect(
      within(mainNav())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Services', 'Book', 'Assistant', 'My bookings']);
  });

  it('shows the admin area to admins only', async () => {
    signInAs(admin);
    renderApp('/');

    expect(await within(mainNav()).findByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(within(mainNav()).queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
    expect(within(mainNav()).queryByRole('link', { name: 'Book' })).not.toBeInTheDocument();
  });

  it('signs out and returns to the guest view', async () => {
    signInAs(customer);
    const { user } = renderApp('/bookings');

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('You have been signed out.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('keeps the session and reports the problem when sign-out fails', async () => {
    signInAs(customer);
    server.use(api.mutation(LogoutMutation, () => graphqlError('BACKEND_UNAVAILABLE', 'down')));
    const { user } = renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText(/temporarily unavailable/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('signs the user out when the client reports an expired session', async () => {
    signInAs(customer);
    let reportExpired: () => void = () => {
      throw new Error('client was not created');
    };
    renderApp('/', {
      createClient: (options) => {
        reportExpired = options.onUnauthenticated;
        return createUrqlClient(options);
      },
    });
    expect(await screen.findByText('Demo Customer')).toBeInTheDocument();

    mockSession.user = null; // the BFF cleared the cookie
    act(() => {
      reportExpired();
    });

    expect(
      await screen.findByText('Your session has expired. Please sign in again.'),
    ).toBeInTheDocument();
    expect(
      await within(screen.getByRole('banner')).findByRole('link', { name: 'Sign in' }),
    ).toBeInTheDocument();
  });

  it('sets the page title and moves focus to the main region on navigation', async () => {
    const { user } = renderApp('/');
    const signIn = await within(screen.getByRole('banner')).findByRole('link', { name: 'Sign in' });
    expect(document.title).toBe('Booking');

    await user.click(signIn);

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(document.title).toBe('Sign in · Booking');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
