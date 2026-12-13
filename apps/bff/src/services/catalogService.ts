import type { BookingApi, ServiceRequestDto } from '../clients/bookingApi/client.js';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import { parseId, parseIds, toPage, toService, toStaff, validatePaging } from './mappers.js';
import type {
  CreateStaffInputModel,
  ListArgs,
  PageModel,
  ServiceInputModel,
  ServiceModel,
  StaffModel,
  UpdateStaffInputModel,
  WorkingHoursModel,
} from './models.js';

export interface CatalogService {
  listServices(args: ListArgs): Promise<PageModel<ServiceModel>>;
  getService(id: string): Promise<ServiceModel | null>;
  createService(input: ServiceInputModel): Promise<ServiceModel>;
  updateService(id: string, input: ServiceInputModel): Promise<ServiceModel>;
  deactivateService(id: string): Promise<true>;
  listStaff(args: ListArgs): Promise<PageModel<StaffModel>>;
  getStaff(id: string): Promise<StaffModel | null>;
  createStaff(input: CreateStaffInputModel): Promise<StaffModel>;
  updateStaff(id: string, input: UpdateStaffInputModel): Promise<StaffModel>;
  deactivateStaff(id: string): Promise<true>;
  replaceWorkingHours(staffId: string, days: readonly WorkingHoursModel[]): Promise<StaffModel>;
}

/**
 * booking-api answers 401 to a stale token even on public endpoints. The client has already
 * cleared the cookie by then, so public reads are retried once without the token.
 */
async function withPublicFallback<T>(
  read: (api: BookingApi) => Promise<T>,
  api: BookingApi,
  anonymousApi: BookingApi | undefined,
): Promise<T> {
  try {
    return await read(api);
  } catch (error) {
    if (anonymousApi && error instanceof BookingApiError && error.status === 401) {
      return read(anonymousApi);
    }
    throw error;
  }
}

async function nullIfNotFound<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof BookingApiError && error.status === 404) return null;
    throw error;
  }
}

function toServiceRequest(input: ServiceInputModel): ServiceRequestDto {
  return {
    name: input.name,
    durationMinutes: input.durationMinutes,
    price: Number(input.price),
    ...(input.description != null ? { description: input.description } : {}),
    ...(input.active != null ? { active: input.active } : {}),
  };
}

/**
 * @param anonymousApi client without the session token; pass it when the caller has a token,
 *   so public reads survive an expired session.
 */
export function createCatalogService(api: BookingApi, anonymousApi?: BookingApi): CatalogService {
  const publicRead = <T>(read: (client: BookingApi) => Promise<T>) =>
    withPublicFallback(read, api, anonymousApi);

  return {
    async listServices({ includeInactive, page, size }) {
      validatePaging(page, size);
      const result = await publicRead((client) =>
        client.listServices({ includeInactive, page, size }),
      );
      return toPage(result, toService);
    },

    async getService(id) {
      const serviceId = parseId(id);
      const dto = await nullIfNotFound(() => publicRead((client) => client.getService(serviceId)));
      return dto ? toService(dto) : null;
    },

    async createService(input) {
      return toService(await api.createService(toServiceRequest(input)));
    },

    async updateService(id, input) {
      return toService(await api.updateService(parseId(id), toServiceRequest(input)));
    },

    async deactivateService(id) {
      await api.deactivateService(parseId(id));
      return true;
    },

    async listStaff({ includeInactive, page, size }) {
      validatePaging(page, size);
      const result = await publicRead((client) =>
        client.listStaff({ includeInactive, page, size }),
      );
      return toPage(result, toStaff);
    },

    async getStaff(id) {
      const staffId = parseId(id);
      const dto = await nullIfNotFound(() => publicRead((client) => client.getStaff(staffId)));
      return dto ? toStaff(dto) : null;
    },

    async createStaff(input) {
      return toStaff(
        await api.createStaff({
          email: input.email,
          password: input.password,
          fullName: input.fullName,
          serviceIds: parseIds(input.serviceIds, 'serviceIds'),
        }),
      );
    },

    async updateStaff(id, input) {
      return toStaff(
        await api.updateStaff(parseId(id), {
          fullName: input.fullName,
          active: input.active,
          serviceIds: parseIds(input.serviceIds, 'serviceIds'),
        }),
      );
    },

    async deactivateStaff(id) {
      await api.deactivateStaff(parseId(id));
      return true;
    },

    async replaceWorkingHours(staffId, days) {
      return toStaff(
        await api.replaceWorkingHours(parseId(staffId, 'staffId'), {
          days: days.map(({ dayOfWeek, startTime, endTime }) => ({
            dayOfWeek,
            startTime,
            endTime,
          })),
        }),
      );
    },
  };
}
