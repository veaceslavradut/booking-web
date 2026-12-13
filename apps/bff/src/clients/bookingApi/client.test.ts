import { describe, expect, it, vi } from 'vitest';
import { createBookingApi } from './client.js';
import { BookingApiError } from './errors.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup(respond: (request: Request) => Response | Promise<Response>) {
  const requests: Request[] = [];
  const fetch = vi.fn((request: Request) => {
    requests.push(request);
    return Promise.resolve(respond(request));
  });
  const factory = createBookingApi({ baseUrl: 'http://api.test', timeoutMs: 1000, fetch });
  return { factory, requests };
}

describe('createBookingApi', () => {
  it('sends the bearer token and client IP of the caller', async () => {
    const { factory, requests } = setup(() => json({ id: 1 }));

    await factory.forCaller({ token: 'jwt', clientIp: '203.0.113.7' }).me();

    const [request] = requests;
    expect(request?.url).toBe('http://api.test/api/users/me');
    expect(request?.headers.get('authorization')).toBe('Bearer jwt');
    expect(request?.headers.get('x-forwarded-for')).toBe('203.0.113.7');
  });

  it('omits auth headers for anonymous callers', async () => {
    const { factory, requests } = setup(() =>
      json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
    );

    await factory.forCaller({}).listServices({ includeInactive: false, page: 1, size: 5 });

    const [request] = requests;
    expect(request?.headers.has('authorization')).toBe(false);
    expect(request?.url).toBe('http://api.test/api/services?includeInactive=false&page=1&size=5');
  });

  it('sends JSON bodies and path ids', async () => {
    const { factory, requests } = setup(() => json({ id: 7 }));

    await factory.forCaller({ token: 'jwt' }).updateService(7, {
      name: 'Haircut',
      durationMinutes: 45,
      price: 30,
    });

    const [request] = requests;
    expect(request?.method).toBe('PUT');
    expect(request?.url).toBe('http://api.test/api/services/7');
    expect(await request?.json()).toEqual({ name: 'Haircut', durationMinutes: 45, price: 30 });
  });

  it('queries availability and leaves out an absent time zone', async () => {
    const { factory, requests } = setup(() => json({ slots: [] }));
    const api = factory.forCaller({});

    await api.getAvailability({ serviceId: 1, staffId: 2, date: '2026-12-14' });
    await api.getAvailability({
      serviceId: 1,
      staffId: 2,
      date: '2026-12-14',
      timeZone: 'Europe/Berlin',
    });

    expect(requests.map((request) => request.url)).toEqual([
      'http://api.test/api/availability?serviceId=1&staffId=2&date=2026-12-14',
      'http://api.test/api/availability?serviceId=1&staffId=2&date=2026-12-14&timeZone=Europe%2FBerlin',
    ]);
  });

  it('calls the booking and payment endpoints', async () => {
    const { factory, requests } = setup(() => json({ id: 7 }));
    const api = factory.forCaller({ token: 'jwt' });

    await api.createBooking({ serviceId: 1, staffId: 2, startAt: '2026-12-14T09:00:00+02:00' });
    await api.getBooking(7);
    await api.startCheckout(7);
    await api.completeFakeCheckout('fake_cs_1');
    await api.listMyBookings({ page: 1, size: 10 });
    await api.cancelBooking(7);
    await api.myStaffSchedule({ from: '2026-12-14', to: '2026-12-20' });

    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      'POST http://api.test/api/bookings',
      'GET http://api.test/api/bookings/7',
      'POST http://api.test/api/bookings/7/payment',
      'POST http://api.test/api/payments/fake/fake_cs_1/complete',
      'GET http://api.test/api/bookings/me?page=1&size=10&sort=startAt%2CDESC',
      'POST http://api.test/api/bookings/7/cancel',
      'GET http://api.test/api/staff/me/bookings?from=2026-12-14&to=2026-12-20',
    ]);
  });

  it('resolves 204 responses without a body', async () => {
    const { factory } = setup(() => new Response(null, { status: 204 }));

    await expect(factory.forCaller({ token: 'jwt' }).deactivateService(3)).resolves.toBeUndefined();
  });

  it('maps RFC 7807 problem details with field errors', async () => {
    const { factory } = setup(() =>
      json(
        {
          status: 400,
          title: 'Bad Request',
          detail: 'Request validation failed',
          errors: { password: 'must not be blank' },
        },
        400,
      ),
    );

    const error = await factory
      .forCaller({})
      .login({ email: 'a@b.c', password: '' })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BookingApiError);
    expect(error).toMatchObject({
      status: 400,
      kind: 'http',
      message: 'Request validation failed',
      fieldErrors: { password: 'must not be blank' },
    });
  });

  it('falls back to the HTTP status when the error body is not a problem detail', async () => {
    const { factory } = setup(() => new Response('<html>Bad gateway</html>', { status: 502 }));

    await expect(factory.forCaller({}).me()).rejects.toMatchObject({
      status: 502,
      message: 'booking-api request failed with HTTP 502',
    });
  });

  it('notifies the caller when booking-api rejects its token', async () => {
    const onUnauthorized = vi.fn(() => Promise.resolve());
    const { factory } = setup(() =>
      json({ status: 401, detail: 'A valid bearer token is required' }, 401),
    );

    await expect(
      factory.forCaller({ token: 'expired', onUnauthorized }).me(),
    ).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('does not treat a failed anonymous login as an expired session', async () => {
    const onUnauthorized = vi.fn(() => Promise.resolve());
    const { factory } = setup(() =>
      json({ status: 401, detail: 'Invalid email or password' }, 401),
    );

    await expect(
      factory.forCaller({ onUnauthorized }).login({ email: 'a@b.c', password: 'wrong' }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid email or password' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('maps network failures to an unreachable error', async () => {
    const factory = createBookingApi({
      baseUrl: 'http://api.test',
      timeoutMs: 1000,
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });

    await expect(factory.forCaller({}).me()).rejects.toMatchObject({
      status: 503,
      kind: 'unreachable',
    });
  });

  it('maps timeouts to a timeout error', async () => {
    const factory = createBookingApi({
      baseUrl: 'http://api.test',
      timeoutMs: 1000,
      fetch: () => Promise.reject(new DOMException('The operation timed out', 'TimeoutError')),
    });

    await expect(factory.forCaller({}).me()).rejects.toMatchObject({
      status: 504,
      kind: 'timeout',
    });
  });

  it('rejects a successful response without a body where one is expected', async () => {
    const { factory } = setup(() => new Response(null, { status: 204 }));

    await expect(factory.forCaller({ token: 'jwt' }).me()).rejects.toMatchObject({
      kind: 'invalid-response',
    });
  });
});
