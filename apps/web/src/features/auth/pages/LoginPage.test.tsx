import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoginMutation } from '../api';
import { api, customer, graphqlError, signInAs } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';

async function fillAndSubmit(
  user: ReturnType<typeof renderApp>['user'],
  email: string,
  password: string,
) {
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('validates the form before calling the API', async () => {
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('ignores spaces around a pasted email address', async () => {
    const { user, router } = renderApp('/login');

    await fillAndSubmit(user, '  customer@booking.local ', 'Customer123!');

    expect(await screen.findByText('Demo Customer')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('shows wrong credentials as a form error and stays on the page', async () => {
    const { user, router } = renderApp('/login');

    await fillAndSubmit(user, 'customer@booking.local', 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(router.state.location.pathname).toBe('/login');
  });

  it('shows backend validation errors next to the fields', async () => {
    server.use(
      api.mutation(LoginMutation, () =>
        graphqlError('BAD_USER_INPUT', 'Request validation failed', {
          email: 'must be a well-formed email address',
        }),
      ),
    );
    const { user } = renderApp('/login');

    await fillAndSubmit(user, 'customer@booking.local', 'whatever');

    expect(await screen.findByText('must be a well-formed email address')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a friendly message when the server is unreachable', async () => {
    server.use(api.mutation(LoginMutation, () => Response.error()));
    const { user } = renderApp('/login');

    await fillAndSubmit(user, 'customer@booking.local', 'Customer123!');

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach the server/i);
  });

  it('returns the user to the protected page they asked for', async () => {
    const { user, router } = renderApp('/bookings');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    await fillAndSubmit(user, 'customer@booking.local', 'Customer123!');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/bookings');
    });
    expect(await screen.findByText('Welcome back, Demo Customer!')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('sends each role to its home page by default', async () => {
    const { user, router } = renderApp('/login');

    await fillAndSubmit(user, 'admin@booking.local', 'Admin123!');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/services');
    });
    expect(await screen.findByRole('heading', { name: 'Services', level: 1 })).toBeInTheDocument();
  });

  it('ignores redirect targets outside the app', async () => {
    const { user, router } = renderApp('/login', { state: { from: '//evil.example/phish' } });

    await fillAndSubmit(user, 'customer@booking.local', 'Customer123!');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('fills the form from a demo account', async () => {
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Use Customer' }));

    expect(screen.getByLabelText('Email')).toHaveValue('customer@booking.local');
    expect(screen.getByLabelText('Password')).toHaveValue('Customer123!');
  });

  it('redirects signed-in users away from the sign-in page', async () => {
    signInAs(customer);
    const { router } = renderApp('/login');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });
});
