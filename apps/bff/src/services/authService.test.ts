import { describe, expect, it, vi } from 'vitest';
import type { BookingApi, CallerContext } from '../clients/bookingApi/client.js';
import type { SessionStore } from '../session.js';
import {
  authDto,
  httpFailure,
  stubBookingApi,
  stubBookingApiFactory,
  userDto,
} from '../testing/bookingApiStub.js';
import { createAuthService } from './authService.js';
import { SignInRequiredError } from './errors.js';

/** In-memory session; start and clear are mocks so tests can assert on them. */
function memorySession() {
  const session = {
    token: undefined as string | undefined,
    expiresIn: undefined as number | undefined,
    getToken: () => Promise.resolve(session.token),
    start: vi.fn((token: string, expiresIn: number) => {
      session.token = token;
      session.expiresIn = expiresIn;
      return Promise.resolve();
    }),
    clear: vi.fn(() => {
      session.token = undefined;
      return Promise.resolve();
    }),
  };
  return session satisfies SessionStore;
}

function setup(options: {
  caller?: CallerContext;
  /** Caller-bound client (session token). */
  api?: Partial<BookingApi>;
  /** Token-less client used for login and register; defaults to `api`. */
  anonymous?: Partial<BookingApi>;
  meWithToken?: (token: string | undefined) => Promise<ReturnType<typeof userDto>>;
}) {
  const caller = options.caller ?? { clientIp: '203.0.113.7' };
  const session = memorySession();
  const { factory, callers } = stubBookingApiFactory((c) => ({
    me: () => options.meWithToken?.(c.token) ?? Promise.resolve(userDto()),
  }));
  const api = stubBookingApi(options.api);
  const auth = createAuthService({
    api,
    anonymousApi: options.anonymous ? stubBookingApi(options.anonymous) : api,
    factory,
    caller,
    session,
  });
  return { auth, session, callers };
}

describe('auth service', () => {
  it('returns null for guests without calling booking-api', async () => {
    const me = vi.fn();
    const { auth } = setup({ api: { me } });

    await expect(auth.me()).resolves.toBeNull();
    expect(me).not.toHaveBeenCalled();
  });

  it('returns the current user for a session token', async () => {
    const { auth } = setup({
      caller: { token: 'jwt' },
      api: { me: () => Promise.resolve(userDto({ id: 7, role: 'ADMIN' })) },
    });

    await expect(auth.me()).resolves.toMatchObject({ id: '7', role: 'ADMIN' });
  });

  it('returns null when booking-api rejects the session token', async () => {
    const { auth } = setup({
      caller: { token: 'expired' },
      api: { me: () => Promise.reject(httpFailure(401)) },
    });

    await expect(auth.me()).resolves.toBeNull();
  });

  it('rethrows other failures when loading the current user', async () => {
    const { auth } = setup({
      caller: { token: 'jwt' },
      api: { me: () => Promise.reject(httpFailure(500)) },
    });

    await expect(auth.me()).rejects.toMatchObject({ status: 500 });
  });

  it('signs in, loads the profile with the new token and starts the session', async () => {
    const login = vi.fn(() => Promise.resolve(authDto({ accessToken: 'new-jwt', expiresIn: 900 })));
    const { auth, session, callers } = setup({ api: { login } });

    const user = await auth.login({ email: 'customer@booking.local', password: 'Customer123!' });

    expect(user).toMatchObject({ id: '4', email: 'customer@booking.local' });
    expect(callers).toEqual([{ clientIp: '203.0.113.7', token: 'new-jwt' }]);
    expect(session.start).toHaveBeenCalledWith('new-jwt', 900);
  });

  it('does not start a session when the profile cannot be loaded', async () => {
    const { auth, session } = setup({
      api: { login: () => Promise.resolve(authDto()) },
      meWithToken: () => Promise.reject(httpFailure(500)),
    });

    await expect(auth.login({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({
      status: 500,
    });
    expect(session.start).not.toHaveBeenCalled();
  });

  it('propagates invalid credentials', async () => {
    const { auth, session } = setup({
      api: { login: () => Promise.reject(httpFailure(401, 'Invalid email or password')) },
    });

    await expect(auth.login({ email: 'a@b.c', password: 'wrong' })).rejects.toMatchObject({
      message: 'Invalid email or password',
    });
    expect(session.start).not.toHaveBeenCalled();
  });

  it('registers and then signs the new customer in', async () => {
    const register = vi.fn(() => Promise.resolve(userDto({ id: 10 })));
    const login = vi.fn(() => Promise.resolve(authDto()));
    const { auth, session } = setup({ api: { register, login } });
    const input = { email: 'new@booking.local', password: 'Secret123!', fullName: 'New Customer' };

    await auth.register(input);

    expect(register).toHaveBeenCalledWith(input);
    expect(login).toHaveBeenCalledWith({ email: input.email, password: input.password });
    expect(session.start).toHaveBeenCalledOnce();
  });

  it('signs in without the session token, so a stale cookie cannot block login', async () => {
    const staleLogin = vi.fn(() => Promise.reject(httpFailure(401)));
    const { auth } = setup({
      caller: { token: 'stale' },
      api: { login: staleLogin },
      anonymous: { login: () => Promise.resolve(authDto()) },
    });

    await expect(auth.login({ email: 'a@b.c', password: 'x' })).resolves.toMatchObject({ id: '4' });
    expect(staleLogin).not.toHaveBeenCalled();
  });

  it('reports SIGN_IN_REQUIRED when the account was created but signing in failed', async () => {
    const { auth, session } = setup({
      anonymous: {
        register: () => Promise.resolve(userDto()),
        login: () => Promise.reject(httpFailure(429, 'Too many attempts')),
      },
    });

    await expect(
      auth.register({ email: 'new@booking.local', password: 'Secret123!', fullName: 'New' }),
    ).rejects.toBeInstanceOf(SignInRequiredError);
    expect(session.start).not.toHaveBeenCalled();
  });

  it('propagates registration failures unchanged', async () => {
    const { auth } = setup({
      anonymous: { register: () => Promise.reject(httpFailure(409, 'Email already registered')) },
    });

    await expect(
      auth.register({ email: 'taken@booking.local', password: 'Secret123!', fullName: 'X' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('logs out by clearing the session', async () => {
    const { auth, session } = setup({ caller: { token: 'jwt' } });

    await expect(auth.logout()).resolves.toBe(true);
    expect(session.clear).toHaveBeenCalledOnce();
  });
});
