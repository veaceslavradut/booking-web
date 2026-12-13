import { createServer } from 'node:http';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, CSRF_HEADER, type AppDeps } from './app.js';
import type { BookingApi, CallerContext } from './clients/bookingApi/client.js';
import {
  authDto,
  httpFailure,
  serviceDto,
  stubBookingApiFactory,
  userDto,
} from './testing/bookingApiStub.js';

const ORIGIN = 'http://localhost:5173';

function setup(
  build: (caller: CallerContext) => Partial<BookingApi>,
  env: Partial<AppDeps['env']> = {},
) {
  const { factory, callers } = stubBookingApiFactory(build);
  const yoga = createApp({
    env: {
      allowedOrigins: [ORIGIN],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy: false,
      graphiql: false,
      nodeEnv: 'test',
      logLevel: 'silent',
      ...env,
    },
    logger: pino({ level: 'silent' }),
    bookingApi: factory,
  });
  const server = createServer((req, res) => {
    void yoga(req, res);
  });
  const graphql = (query: string, variables?: Record<string, unknown>) =>
    request(server)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send({ query, variables });
  return { server, graphql, callers };
}

/** Rejects like the real client: notify the caller, then throw 401. */
function rejectToken(caller: CallerContext) {
  return async () => {
    await caller.onUnauthorized?.();
    throw httpFailure(401, 'A valid bearer token is required');
  };
}

const LOGIN = /* GraphQL */ `
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      id
      fullName
      role
    }
  }
`;

describe('GraphQL BFF', () => {
  it('serves the health check', async () => {
    const { server } = setup(() => ({}));
    await request(server).get('/health').expect(200);
  });

  it('lists public services for guests', async () => {
    const { graphql, callers } = setup(() => ({
      listServices: () =>
        Promise.resolve({
          content: [serviceDto()],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
    }));

    const response = await graphql(
      '{ services { items { id name price } pageInfo { totalElements } } }',
    );

    expect(response.body).toEqual({
      data: {
        services: {
          items: [{ id: '1', name: 'Haircut', price: '30.00' }],
          pageInfo: { totalElements: 1 },
        },
      },
    });
    expect(callers[0]?.token).toBeUndefined();
  });

  it('sets an httpOnly session cookie on login and never returns the token', async () => {
    const { graphql } = setup((caller) => ({
      login: () => Promise.resolve(authDto({ accessToken: 'secret-jwt', expiresIn: 3600 })),
      me: () =>
        caller.token === 'secret-jwt' ? Promise.resolve(userDto()) : rejectToken(caller)(),
    }));

    const response = await graphql(LOGIN, {
      input: { email: 'customer@booking.local', password: 'Customer123!' },
    });

    expect(response.body).toEqual({
      data: { login: { id: '4', fullName: 'Demo Customer', role: 'CUSTOMER' } },
    });
    expect(JSON.stringify(response.body)).not.toContain('secret-jwt');
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toMatch(/^booking_session=secret-jwt;/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Secure/);
  });

  it('marks the cookie Secure when configured', async () => {
    const { graphql } = setup(
      () => ({ login: () => Promise.resolve(authDto()), me: () => Promise.resolve(userDto()) }),
      { sessionCookie: { name: 'booking_session', secure: true } },
    );

    const response = await graphql(LOGIN, { input: { email: 'a@b.c', password: 'x' } });

    expect(String(response.headers['set-cookie'])).toMatch(/Secure/);
  });

  it('forwards the session cookie as the booking-api token', async () => {
    const { server, callers } = setup((caller) => ({
      me: () => Promise.resolve(userDto({ id: caller.token === 'jwt-1' ? 1 : 0 })),
    }));

    const response = await request(server)
      .post('/graphql')
      .set('Cookie', 'booking_session=jwt-1')
      .send({ query: '{ me { id } }' });

    expect(response.body).toEqual({ data: { me: { id: '1' } } });
    expect(callers[0]?.token).toBe('jwt-1');
    expect(callers[0]?.clientIp).toMatch(/127\.0\.0\.1|::1/);
  });

  it('clears the cookie when booking-api rejects the token', async () => {
    const { server } = setup((caller) => ({ me: rejectToken(caller) }));

    const response = await request(server)
      .post('/graphql')
      .set('Cookie', 'booking_session=expired')
      .send({ query: '{ me { id } }' });

    expect(response.body).toEqual({ data: { me: null } });
    expect(String(response.headers['set-cookie'])).toMatch(
      /^booking_session=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  describe('with a stale session cookie (booking-api rejects any request carrying it)', () => {
    const staleAware = (caller: CallerContext): Partial<BookingApi> => {
      const reject = rejectToken(caller);
      const whenValid = <T>(value: T) => (caller.token ? reject() : Promise.resolve(value));
      return {
        me: () => (caller.token === 'fresh-jwt' ? Promise.resolve(userDto()) : reject()),
        login: () => whenValid(authDto({ accessToken: 'fresh-jwt' })),
        listServices: () =>
          whenValid({
            content: [serviceDto()],
            page: 0,
            size: 20,
            totalElements: 1,
            totalPages: 1,
          }),
      };
    };

    it('still serves the public catalog to the guest and clears the cookie', async () => {
      const { server } = setup(staleAware);

      const response = await request(server)
        .post('/graphql')
        .set('Cookie', 'booking_session=stale')
        .send({ query: '{ me { id } services { items { id } } }' });

      expect(response.body).toEqual({ data: { me: null, services: { items: [{ id: '1' }] } } });
      expect(String(response.headers['set-cookie'])).toMatch(/^booking_session=;/);
    });

    it('lets the user sign in again', async () => {
      const { server } = setup(staleAware);

      const response = await request(server)
        .post('/graphql')
        .set('Cookie', 'booking_session=stale')
        .send({ query: LOGIN, variables: { input: { email: 'a@b.c', password: 'x' } } });

      expect(response.body).toEqual({
        data: { login: { id: '4', fullName: 'Demo Customer', role: 'CUSTOMER' } },
      });
      expect(String(response.headers['set-cookie'])).toMatch(/booking_session=fresh-jwt;/);
    });
  });

  it('keeps a valid session when a login attempt fails', async () => {
    const { server } = setup((caller) => ({
      login: () =>
        caller.token
          ? rejectToken(caller)()
          : Promise.reject(httpFailure(401, 'Invalid email or password')),
    }));

    const response = await request(server)
      .post('/graphql')
      .set('Cookie', 'booking_session=valid')
      .send({ query: LOGIN, variables: { input: { email: 'a@b.c', password: 'wrong' } } });

    expect(response.body).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHENTICATED' } }] });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('clears the cookie on logout', async () => {
    const { server } = setup(() => ({}));

    const response = await request(server)
      .post('/graphql')
      .set('Cookie', 'booking_session=jwt')
      .send({ query: 'mutation { logout }' });

    expect(response.body).toEqual({ data: { logout: true } });
    expect(String(response.headers['set-cookie'])).toMatch(/^booking_session=;/);
  });

  it('returns backend errors with extensions.code and field errors', async () => {
    const { graphql } = setup(() => ({
      login: () =>
        Promise.reject(
          httpFailure(400, 'Request validation failed', { password: 'must not be blank' }),
        ),
    }));

    const response = await graphql(LOGIN, { input: { email: 'a@b.c', password: '' } });

    expect(response.body).toEqual({
      data: null,
      errors: [
        {
          message: 'Request validation failed',
          path: ['login'],
          extensions: { code: 'BAD_USER_INPUT', fieldErrors: { password: 'must not be blank' } },
        },
      ],
    });
  });

  it('masks unexpected errors', async () => {
    const { graphql } = setup(() => ({
      getService: () => Promise.reject(new Error('db password leaked')),
    }));

    const response = await graphql('{ service(id: "1") { id } }');

    expect(JSON.stringify(response.body)).not.toContain('leaked');
    expect(response.body).toMatchObject({
      errors: [{ path: ['service'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
  });

  it('rejects invalid scalar input before calling booking-api', async () => {
    const { graphql, callers } = setup(() => ({}));

    const response = await graphql(
      'mutation { createService(input: { name: "X", durationMinutes: 30, price: "-5" }) { id } }',
    );

    expect(response.body).toMatchObject({
      errors: [{ message: expect.stringMatching(/Decimal/) as string }],
    });
    expect(callers).toHaveLength(0);
  });

  it('blocks simple GET requests without the CSRF header', async () => {
    const { server } = setup(() => ({}));

    await request(server).get('/graphql').query({ query: '{ me { id } }' }).expect(403);
    await request(server)
      .get('/graphql')
      .set(CSRF_HEADER, '1')
      .query({ query: '{ me { id } }' })
      .expect(200);
  });

  it('allows credentialed CORS only for configured origins', async () => {
    const { server } = setup(() => ({}));

    const allowed = await request(server)
      .options('/graphql')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'POST');
    expect(allowed.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const denied = await request(server)
      .options('/graphql')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(denied.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});
