import type {
  BookingDto,
  CheckoutDto,
  ServiceDto,
  StaffDto,
  UserDto,
} from '../clients/bookingApi/client.js';
import { InvalidInputError } from './errors.js';
import type {
  BookingModel,
  CheckoutModel,
  PageInfoModel,
  ServiceModel,
  StaffModel,
  UserModel,
} from './models.js';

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

/** The length only; booking-api checks that the zone id exists. */
export function validateTimeZone(timeZone: string | null | undefined): void {
  if (timeZone != null && (timeZone.length === 0 || timeZone.length > 64)) {
    throw new InvalidInputError('Invalid time zone', {
      timeZone: 'must be an IANA time zone such as Europe/Chisinau',
    });
  }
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

export function toBooking(dto: BookingDto): BookingModel {
  // OpenAPI has no nullability; booking-api sends null once the booking is paid or cancelled.
  const paymentDeadline = dto.paymentDeadline as string | null | undefined;
  return {
    id: String(dto.id),
    status: dto.status,
    service: { id: String(dto.serviceId), name: dto.serviceName },
    staff: { id: String(dto.staffId), fullName: dto.staffName },
    customer: { id: String(dto.customerId), fullName: dto.customerName },
    start: dto.start,
    end: dto.end,
    price: formatDecimal(dto.price),
    currency: dto.currency.toUpperCase(),
    paymentDeadline: paymentDeadline ?? null,
    createdAt: dto.createdAt,
  };
}

export function toCheckout(dto: CheckoutDto): CheckoutModel {
  return {
    bookingId: String(dto.bookingId),
    provider: dto.provider,
    status: dto.status,
    amount: formatDecimal(dto.amount),
    currency: dto.currency.toUpperCase(),
    // The fake provider's URL is an API endpoint, not a page for the browser.
    checkoutUrl: dto.provider === 'STRIPE' ? dto.checkoutUrl : null,
    expiresAt: dto.expiresAt,
  };
}
