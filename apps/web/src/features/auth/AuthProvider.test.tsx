import { act, screen, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Client } from 'urql';
import { createUrqlClient, type UrqlClientOptions } from '../../app/urqlClient';
import { api, customer, graphqlError, mockSession } from '../../test/handlers';
import { renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { MeQuery } from './api';

/** Records every client the provider creates, with its expiry callback. */
function trackClients() {
  const created: UrqlClientOptions[] = [];
  const createClient = (options: UrqlClientOptions): Client => {
    created.push(options);
    return createUrqlClient(options);
  };
  return { created, createClient };
}

async function signInAsCustomer(user: ReturnType<typeof renderApp>['user']) {
  await user.type(await screen.findByLabelText('Email'), 'customer@booking.local');
  await user.type(screen.getByLabelText('Password'), 'Customer123!');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText('Demo Customer');
}

describe('AuthProvider', () => {
  it('trusts the login result instead of asking the BFF again', async () => {
    let meCalls = 0;
    server.use(
      api.query(MeQuery, () => {
        meCalls += 1;
        // Only the first check (on page load) succeeds; a second one would sign the user out.
        return meCalls === 1
          ? HttpResponse.json({ data: { me: mockSession.user } })
          : graphqlError('BACKEND_UNAVAILABLE', 'down');
      }),
    );
    const { user } = renderApp('/login');

    await signInAsCustomer(user);

    expect(meCalls).toBe(1);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('ignores an expired-session report from a client it already replaced', async () => {
    const { created, createClient } = trackClients();
    const { user } = renderApp('/login', { createClient });
    await screen.findByLabelText('Email');
    const guestClient = created.at(-1);

    await signInAsCustomer(user);
    act(() => {
      guestClient?.onUnauthenticated();
    });

    expect(screen.getByText('Demo Customer')).toBeInTheDocument();
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
  });

  it('starts a fresh client on sign-out', async () => {
    mockSession.user = customer;
    const { created, createClient } = trackClients();
    const { user } = renderApp('/', { createClient });
    await screen.findByText('Demo Customer');
    const before = created.length;

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(
      await within(screen.getByRole('banner')).findByRole('link', { name: 'Sign in' }),
    ).toBeInTheDocument();
    expect(created.length).toBe(before + 1);
  });
});
