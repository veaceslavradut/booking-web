// Models the services return. They mirror the GraphQL schema; the generated resolver types
// check at compile time that resolvers can return them unchanged.

export type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';
export type DayOfWeek =
  'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export interface UserModel {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  createdAt: string;
}

export interface ServiceModel {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  /** Two-decimal string, e.g. "30.00". */
  price: string;
  active: boolean;
}

export interface WorkingHoursModel {
  dayOfWeek: DayOfWeek;
  /** "HH:mm" */
  startTime: string;
  /** "HH:mm" */
  endTime: string;
}

export interface StaffModel {
  id: string;
  fullName: string;
  active: boolean;
  services: { id: string; name: string; durationMinutes: number }[];
  workingHours: WorkingHoursModel[];
}

export interface PageInfoModel {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageModel<T> {
  items: T[];
  pageInfo: PageInfoModel;
}

export interface ListArgs {
  includeInactive: boolean;
  page: number;
  size: number;
}

export interface ServiceInputModel {
  name: string;
  description?: string | null | undefined;
  durationMinutes: number;
  /** Validated decimal string from the Decimal scalar. */
  price: string;
  active?: boolean | null | undefined;
}

export interface CreateStaffInputModel {
  email: string;
  password: string;
  fullName: string;
  serviceIds: readonly string[];
}

export interface UpdateStaffInputModel {
  fullName: string;
  active: boolean;
  serviceIds: readonly string[];
}
