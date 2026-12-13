import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import type { BookingApi } from '../../clients/bookingApi/client.js';
import { serviceDto, staffDto, stubBookingApiFactory } from '../../testing/bookingApiStub.js';

function execute(
  api: Partial<BookingApi>,
  query: string,
  trustProxy = false,
  headers: Record<string, string> = {},
) {
  const { factory, callers } = stubBookingApiFactory(() => api);
  const yoga = createApp({
    env: {
      allowedOrigins: [],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy,
      graphiql: false,
      nodeEnv: 'test',
      logLevel: 'silent',
    },
    logger: pino({ level: 'silent' }),
    bookingApi: factory,
  });
  const response = Promise.resolve(
    yoga.fetch('http://bff.test/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ query }),
    }),
  );
  return {
    callers,
    body: response.then(
      (r: Response) => r.json() as Promise<{ data?: unknown; errors?: unknown[] }>,
    ),
  };
}

const page = <T>(content: T[]) => ({ content, page: 0, size: 20, totalElements: 1, totalPages: 1 });

describe('catalog resolvers', () => {
  it('passes list arguments with schema defaults', async () => {
    const listStaff = vi.fn(() => Promise.resolve(page([staffDto()])));

    const { body } = execute(
      { listStaff },
      '{ staff { items { id workingHours { startTime } } } }',
    );

    expect(await body).toEqual({
      data: { staff: { items: [{ id: '1', workingHours: [{ startTime: '09:00' }] }] } },
    });
    expect(listStaff).toHaveBeenCalledWith({ includeInactive: false, page: 0, size: 20 });
  });

  it('resolves single service and staff lookups', async () => {
    const { body } = execute(
      {
        getService: () => Promise.resolve(serviceDto({ id: 5 })),
        getStaff: () => Promise.resolve(staffDto({ id: 6 })),
      },
      '{ service(id: "5") { id price } staffMember(id: "6") { id fullName } }',
    );

    expect(await body).toEqual({
      data: {
        service: { id: '5', price: '30.00' },
        staffMember: { id: '6', fullName: 'Anna Novak' },
      },
    });
  });

  it('runs service mutations', async () => {
    const createService = vi.fn(() => Promise.resolve(serviceDto({ id: 9 })));
    const updateService = vi.fn(() => Promise.resolve(serviceDto({ id: 9, price: 35 })));
    const deactivateService = vi.fn(() => Promise.resolve());

    const { body } = execute(
      { createService, updateService, deactivateService },
      `mutation {
        created: createService(input: { name: "Haircut", durationMinutes: 45, price: "30" }) { id }
        updated: updateService(id: "9", input: { name: "Haircut", durationMinutes: 45, price: "35.00" }) { price }
        deactivated: deactivateService(id: "9")
      }`,
    );

    expect(await body).toEqual({
      data: { created: { id: '9' }, updated: { price: '35.00' }, deactivated: true },
    });
    expect(createService).toHaveBeenCalledWith({ name: 'Haircut', durationMinutes: 45, price: 30 });
    expect(updateService).toHaveBeenCalledWith(9, {
      name: 'Haircut',
      durationMinutes: 45,
      price: 35,
    });
  });

  it('runs staff mutations', async () => {
    const createStaff = vi.fn(() => Promise.resolve(staffDto({ id: 3 })));
    const updateStaff = vi.fn(() => Promise.resolve(staffDto({ id: 3, active: false })));
    const deactivateStaff = vi.fn(() => Promise.resolve());
    const replaceWorkingHours = vi.fn(() => Promise.resolve(staffDto({ id: 3 })));

    const { body } = execute(
      { createStaff, updateStaff, deactivateStaff, replaceWorkingHours },
      `mutation {
        created: createStaff(input: { email: "a@b.c", password: "Secret123!", fullName: "Anna", serviceIds: ["1"] }) { id }
        updated: updateStaff(id: "3", input: { fullName: "Anna", active: false, serviceIds: [] }) { active }
        hours: replaceWorkingHours(staffId: "3", days: [{ dayOfWeek: MONDAY, startTime: "10:00", endTime: "18:00" }]) { id }
        deactivated: deactivateStaff(id: "3")
      }`,
    );

    expect(await body).toEqual({
      data: {
        created: { id: '3' },
        updated: { active: false },
        hours: { id: '3' },
        deactivated: true,
      },
    });
    expect(replaceWorkingHours).toHaveBeenCalledWith(3, {
      days: [{ dayOfWeek: 'MONDAY', startTime: '10:00', endTime: '18:00' }],
    });
  });

  it('uses the proxy-appended (rightmost) X-Forwarded-For entry only behind a trusted proxy', async () => {
    const listServices = () => Promise.resolve(page([serviceDto()]));
    const headers = { 'x-forwarded-for': '198.51.100.4, 10.0.0.1' };

    const trusted = execute({ listServices }, '{ services { items { id } } }', true, headers);
    await trusted.body;
    const untrusted = execute({ listServices }, '{ services { items { id } } }', false, headers);
    await untrusted.body;

    // "198.51.100.4" was sent by the client and could be spoofed; our proxy appended "10.0.0.1".
    expect(trusted.callers[0]?.clientIp).toBe('10.0.0.1');
    expect(untrusted.callers[0]?.clientIp).toBeUndefined();
  });
});
