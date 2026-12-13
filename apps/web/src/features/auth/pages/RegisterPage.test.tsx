import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RegisterMutation } from '../api';
import { api, graphqlError } from '../../../test/handlers';
import { renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';

async function fillAndSubmit(user: ReturnType<typeof renderApp>['user'], password = 'Secret123!') {
  await user.type(await screen.findByLabelText('Full name'), 'Jane Doe');
  await user.type(screen.getByLabelText('Email'), 'jane@example.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('RegisterPage', () => {
  it('creates the account, signs in and opens the catalog', async () => {
    const { user, router } = renderApp('/register');

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(await screen.findByText('Welcome, Jane Doe!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('enforces the password length the backend can sign in with', async () => {
    const { user } = renderApp('/register');

    await fillAndSubmit(user, 'short');

    expect(await screen.findByText('Use at least 8 characters')).toBeInTheDocument();
  });

  it('shows an email that is already taken on the email field', async () => {
    server.use(
      api.mutation(RegisterMutation, () =>
        graphqlError('CONFLICT', 'An account with this email already exists'),
      ),
    );
    const { user } = renderApp('/register');

    await fillAndSubmit(user);

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks the user to sign in when the account exists but auto sign-in failed', async () => {
    server.use(
      api.mutation(RegisterMutation, () =>
        graphqlError('SIGN_IN_REQUIRED', 'Your account was created. Please sign in.'),
      ),
    );
    const { user, router } = renderApp('/register');

    await fillAndSubmit(user);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Your account was created');
    expect(screen.getByLabelText('Email')).toHaveValue('jane@example.com');
  });

  it('shows other server errors above the form', async () => {
    server.use(api.mutation(RegisterMutation, () => graphqlError('BACKEND_UNAVAILABLE', 'down')));
    const { user } = renderApp('/register');

    await fillAndSubmit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
  });
});
