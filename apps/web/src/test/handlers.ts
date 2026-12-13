import { HttpResponse } from 'msw';
import { graphql, type GraphQLResponseBody } from 'msw/graphql';
import { LoginMutation, LogoutMutation, MeQuery, RegisterMutation } from '../features/auth/api';
import { ServicesQuery } from '../features/catalog/api';
import type { ServicesQuery as ServicesResult, SessionUserFragment } from '../gql/graphql';

export const GRAPHQL_URL = new URL('/graphql', window.location.origin).toString();
export const api = graphql.link(GRAPHQL_URL);

export const customer: SessionUserFragment = {
  id: '4',
  email: 'customer@booking.local',
  fullName: 'Demo Customer',
  role: 'CUSTOMER',
};

export const admin: SessionUserFragment = {
  id: '1',
  email: 'admin@booking.local',
  fullName: 'Demo Admin',
  role: 'ADMIN',
};

export const services: ServicesResult['services']['items'] = [
  {
    id: '1',
    name: 'Haircut',
    description: 'Wash, cut and style.',
    durationMinutes: 45,
    price: '30.00',
  },
  {
    id: '3',
    name: 'Hair coloring',
    description: null,
    durationMinutes: 90,
    price: '70.00',
  },
];

export function graphqlError(code: string, message: string, fieldErrors?: Record<string, string>) {
  return HttpResponse.json<GraphQLResponseBody<never>>({
    data: null,
    errors: [{ message, extensions: { code, ...(fieldErrors ? { fieldErrors } : {}) } }],
  });
}

/**
 * Stands in for the BFF's session cookie: login and register set the user, logout clears it,
 * and `me` returns it. Reset after every test.
 */
export const mockSession: { user: SessionUserFragment | null } = { user: null };

/** Starts the test with a signed-in user. */
export function signInAs(user: SessionUserFragment) {
  mockSession.user = user;
}

const meHandler = api.query(MeQuery, () => HttpResponse.json({ data: { me: mockSession.user } }));

export const servicesReturn = (items: ServicesResult['services']['items']) =>
  api.query(ServicesQuery, () =>
    HttpResponse.json({
      data: {
        services: {
          items,
          pageInfo: { totalElements: items.length },
        },
      },
    }),
  );

/** booking-api demo accounts: correct passwords sign in, anything else is rejected. */
export const loginHandler = api.mutation(LoginMutation, ({ variables }) => {
  const accounts: Record<string, [string, SessionUserFragment]> = {
    'customer@booking.local': ['Customer123!', customer],
    'admin@booking.local': ['Admin123!', admin],
  };
  const account = accounts[variables.input.email];
  if (account?.[0] !== variables.input.password) {
    return graphqlError('UNAUTHENTICATED', 'Invalid email or password');
  }
  mockSession.user = account[1];
  return HttpResponse.json({ data: { login: account[1] } });
});

export const registerHandler = api.mutation(RegisterMutation, ({ variables }) => {
  const user: SessionUserFragment = {
    id: '10',
    email: variables.input.email,
    fullName: variables.input.fullName,
    role: 'CUSTOMER',
  };
  mockSession.user = user;
  return HttpResponse.json({ data: { register: user } });
});

export const logoutHandler = api.mutation(LogoutMutation, () => {
  mockSession.user = null;
  return HttpResponse.json({ data: { logout: true } });
});

/** A guest browsing a salon with two services. */
export const defaultHandlers = [
  meHandler,
  servicesReturn(services),
  loginHandler,
  registerHandler,
  logoutHandler,
];
