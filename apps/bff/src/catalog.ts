export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Service {
  id: number;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  active: boolean;
}

export interface StaffService {
  id: number;
  name: string;
  durationMinutes: number;
}

export interface WorkingHours {
  dayOfWeek: 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
  startTime: string;
  endTime: string;
}

export interface Staff {
  id: number;
  fullName: string;
  active: boolean;
  services: StaffService[];
  workingHours: WorkingHours[];
}

export interface ServiceInput {
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  active?: boolean;
}

export interface CreateStaffInput {
  email: string;
  password: string;
  fullName: string;
  serviceIds: number[];
}

export interface UpdateStaffInput {
  fullName: string;
  active: boolean;
  serviceIds: number[];
}

export interface WorkingHoursInput {
  dayOfWeek: WorkingHours['dayOfWeek'];
  startTime: string;
  endTime: string;
}
