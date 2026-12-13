export type PageResponse<T> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type Service = {
  id: number;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  active: boolean;
};

export type StaffService = {
  id: number;
  name: string;
  durationMinutes: number;
};

export type WorkingHours = {
  dayOfWeek: 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
  startTime: string;
  endTime: string;
};

export type Staff = {
  id: number;
  fullName: string;
  active: boolean;
  services: StaffService[];
  workingHours: WorkingHours[];
};

export type ServiceInput = {
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  active?: boolean;
};

export type CreateStaffInput = {
  email: string;
  password: string;
  fullName: string;
  serviceIds: number[];
};

export type UpdateStaffInput = {
  fullName: string;
  active: boolean;
  serviceIds: number[];
};

export type WorkingHoursInput = {
  dayOfWeek: WorkingHours['dayOfWeek'];
  startTime: string;
  endTime: string;
};
