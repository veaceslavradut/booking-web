import type { ServiceDto, StaffDto, UserDto } from '../clients/bookingApi/client.js';
import { InvalidInputError } from './errors.js';
import type { PageInfoModel, ServiceModel, StaffModel, UserModel } from './models.js';

/** Parses a GraphQL ID into a booking-api numeric id. */
export function parseId(id: string, field = 'id'): number {
  const value = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(value)) {
    throw new InvalidInputError(`Invalid ${field}`, { [field]: 'must be a positive integer id' });
  }
  return value;
}

export function parseIds(ids: readonly string[], field: string): number[] {
  return ids.map((id) => parseId(id, field));
}

export function validatePaging(page: number, size: number): void {
  const errors: Record<string, string> = {};
  if (page < 0) errors.page = 'must be 0 or greater';
  if (size < 1 || size > 100) errors.size = 'must be between 1 and 100';
  if (Object.keys(errors).length > 0) throw new InvalidInputError('Invalid paging', errors);
}

/** 30 → "30.00". booking-api sends BigDecimal as a JSON number. */
export function formatDecimal(amount: number): string {
  return amount.toFixed(2);
}

/** "09:00:00" → "09:00". */
export function formatLocalTime(time: string): string {
  return time.slice(0, 5);
}

export function toUser(dto: UserDto): UserModel {
  return {
    id: String(dto.id),
    email: dto.email,
    fullName: dto.fullName,
    role: dto.role,
    createdAt: dto.createdAt,
  };
}

export function toService(dto: ServiceDto): ServiceModel {
  // OpenAPI marks description as a string, but booking-api sends null when it is not set.
  const description = dto.description as string | null | undefined;
  return {
    id: String(dto.id),
    name: dto.name,
    description: description ?? null,
    durationMinutes: dto.durationMinutes,
    price: formatDecimal(dto.price),
    active: dto.active,
  };
}

export function toStaff(dto: StaffDto): StaffModel {
  return {
    id: String(dto.id),
    fullName: dto.fullName,
    active: dto.active,
    services: dto.services.map((service) => ({
      id: String(service.id),
      name: service.name,
      durationMinutes: service.durationMinutes,
    })),
    workingHours: dto.workingHours.map((hours) => ({
      dayOfWeek: hours.dayOfWeek,
      startTime: formatLocalTime(hours.startTime),
      endTime: formatLocalTime(hours.endTime),
    })),
  };
}

export function toPage<TDto, TModel>(
  page: {
    content: TDto[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  },
  map: (dto: TDto) => TModel,
): { items: TModel[]; pageInfo: PageInfoModel } {
  return {
    items: page.content.map(map),
    pageInfo: {
      page: page.page,
      size: page.size,
      totalElements: page.totalElements,
      totalPages: page.totalPages,
    },
  };
}
