import { describe, expect, it, vi } from 'vitest';
import { httpFailure, serviceDto, staffDto, stubBookingApi } from '../testing/bookingApiStub.js';
import { createCatalogService } from './catalogService.js';
import { InvalidInputError } from './errors.js';

const page = <T>(content: T[]) => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: 1,
});

describe('catalog service', () => {
  it('maps a service page to GraphQL models', async () => {
    const listServices = vi.fn(() => Promise.resolve(page([serviceDto({ id: 2, price: 15 })])));
    const catalog = createCatalogService(stubBookingApi({ listServices }));

    const result = await catalog.listServices({ includeInactive: false, page: 0, size: 20 });

    expect(listServices).toHaveBeenCalledWith({ includeInactive: false, page: 0, size: 20 });
    expect(result).toEqual({
      items: [
        {
          id: '2',
          name: 'Haircut',
          description: 'Wash, cut and style.',
          durationMinutes: 45,
          price: '15.00',
          active: true,
        },
      ],
      pageInfo: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
    });
  });

  it('maps a missing description to null', async () => {
    const dto = { ...serviceDto(), description: null as unknown as string };
    const catalog = createCatalogService(
      stubBookingApi({ getService: () => Promise.resolve(dto) }),
    );

    await expect(catalog.getService('1')).resolves.toMatchObject({ description: null });
  });

  it.each([
    [-1, 20, 'page'],
    [0, 0, 'size'],
    [0, 101, 'size'],
  ])('rejects paging page=%i size=%i', async (pageIndex, size, field) => {
    const catalog = createCatalogService(stubBookingApi());

    await expect(
      catalog.listServices({ includeInactive: false, page: pageIndex, size }),
    ).rejects.toMatchObject({ fieldErrors: { [field]: expect.any(String) as string } });
  });

  it('returns null for an unknown service', async () => {
    const catalog = createCatalogService(
      stubBookingApi({ getService: () => Promise.reject(httpFailure(404)) }),
    );

    await expect(catalog.getService('999')).resolves.toBeNull();
  });

  it('retries public reads without the token when the session token is stale', async () => {
    const stale = stubBookingApi({ listServices: () => Promise.reject(httpFailure(401)) });
    const anonymous = stubBookingApi({ listServices: () => Promise.resolve(page([serviceDto()])) });
    const catalog = createCatalogService(stale, anonymous);

    const result = await catalog.listServices({ includeInactive: false, page: 0, size: 20 });

    expect(result.items).toHaveLength(1);
  });

  it('does not retry when the caller had no token', async () => {
    const catalog = createCatalogService(
      stubBookingApi({ getStaff: () => Promise.reject(httpFailure(401)) }),
    );

    await expect(catalog.getStaff('1')).rejects.toMatchObject({ status: 401 });
  });

  it('rethrows other errors when loading one service', async () => {
    const catalog = createCatalogService(
      stubBookingApi({ getService: () => Promise.reject(httpFailure(500)) }),
    );

    await expect(catalog.getService('1')).rejects.toMatchObject({ status: 500 });
  });

  it.each(['abc', '0', '-1', '1.5', '', '99999999999999999'])(
    'rejects the invalid id %j before calling booking-api',
    async (id) => {
      const getService = vi.fn();
      const catalog = createCatalogService(stubBookingApi({ getService }));

      await expect(catalog.getService(id)).rejects.toBeInstanceOf(InvalidInputError);
      expect(getService).not.toHaveBeenCalled();
    },
  );

  it('converts the decimal price and drops null optional fields when creating a service', async () => {
    const createService = vi.fn(() => Promise.resolve(serviceDto({ id: 9, price: 30.5 })));
    const catalog = createCatalogService(stubBookingApi({ createService }));

    const created = await catalog.createService({
      name: 'Haircut',
      description: null,
      durationMinutes: 45,
      price: '30.50',
      active: null,
    });

    expect(createService).toHaveBeenCalledWith({
      name: 'Haircut',
      durationMinutes: 45,
      price: 30.5,
    });
    expect(created.price).toBe('30.50');
  });

  it('keeps provided optional fields when updating a service', async () => {
    const updateService = vi.fn(() => Promise.resolve(serviceDto()));
    const catalog = createCatalogService(stubBookingApi({ updateService }));

    await catalog.updateService('3', {
      name: 'Haircut',
      description: 'New text',
      durationMinutes: 30,
      price: '25.00',
      active: false,
    });

    expect(updateService).toHaveBeenCalledWith(3, {
      name: 'Haircut',
      description: 'New text',
      durationMinutes: 30,
      price: 25,
      active: false,
    });
  });

  it('deactivates a service', async () => {
    const deactivateService = vi.fn(() => Promise.resolve());
    const catalog = createCatalogService(stubBookingApi({ deactivateService }));

    await expect(catalog.deactivateService('4')).resolves.toBe(true);
    expect(deactivateService).toHaveBeenCalledWith(4);
  });

  it('maps staff with "HH:mm" working hours', async () => {
    const catalog = createCatalogService(
      stubBookingApi({ listStaff: () => Promise.resolve(page([staffDto()])) }),
    );

    const result = await catalog.listStaff({ includeInactive: false, page: 0, size: 20 });

    expect(result.items[0]).toEqual({
      id: '1',
      fullName: 'Anna Novak',
      active: true,
      services: [{ id: '1', name: 'Haircut', durationMinutes: 45 }],
      workingHours: [{ dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '17:00' }],
    });
  });

  it('returns null for an unknown staff member', async () => {
    const catalog = createCatalogService(
      stubBookingApi({ getStaff: () => Promise.reject(httpFailure(404)) }),
    );

    await expect(catalog.getStaff('42')).resolves.toBeNull();
  });

  it('converts service ids when creating and updating staff', async () => {
    const createStaff = vi.fn(() => Promise.resolve(staffDto()));
    const updateStaff = vi.fn(() => Promise.resolve(staffDto()));
    const catalog = createCatalogService(stubBookingApi({ createStaff, updateStaff }));

    await catalog.createStaff({
      email: 'anna@booking.local',
      password: 'Secret123!',
      fullName: 'Anna Novak',
      serviceIds: ['1', '3'],
    });
    await catalog.updateStaff('1', { fullName: 'Anna N.', active: true, serviceIds: ['2'] });

    expect(createStaff).toHaveBeenCalledWith({
      email: 'anna@booking.local',
      password: 'Secret123!',
      fullName: 'Anna Novak',
      serviceIds: [1, 3],
    });
    expect(updateStaff).toHaveBeenCalledWith(1, {
      fullName: 'Anna N.',
      active: true,
      serviceIds: [2],
    });
  });

  it('rejects invalid service ids with a field error', async () => {
    const catalog = createCatalogService(stubBookingApi());

    await expect(
      catalog.updateStaff('1', { fullName: 'Anna', active: true, serviceIds: ['x'] }),
    ).rejects.toMatchObject({ fieldErrors: { serviceIds: expect.any(String) as string } });
  });

  it('deactivates staff and replaces working hours', async () => {
    const deactivateStaff = vi.fn(() => Promise.resolve());
    const replaceWorkingHours = vi.fn(() => Promise.resolve(staffDto()));
    const catalog = createCatalogService(stubBookingApi({ deactivateStaff, replaceWorkingHours }));

    await expect(catalog.deactivateStaff('2')).resolves.toBe(true);
    await catalog.replaceWorkingHours('2', [
      { dayOfWeek: 'FRIDAY', startTime: '10:00', endTime: '18:30' },
    ]);

    expect(deactivateStaff).toHaveBeenCalledWith(2);
    expect(replaceWorkingHours).toHaveBeenCalledWith(2, {
      days: [{ dayOfWeek: 'FRIDAY', startTime: '10:00', endTime: '18:30' }],
    });
  });
});
