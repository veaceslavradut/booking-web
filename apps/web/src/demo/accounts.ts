import type { Role } from '../features/auth/types';

/** booking-api's seeded demo users, also accepted by the in-browser demo backend. */
export interface DemoAccount {
  label: string;
  role: Role;
  email: string;
  password: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    label: 'Customer',
    role: 'CUSTOMER',
    email: 'customer@booking.local',
    password: 'Customer123!',
  },
  { label: 'Staff', role: 'STAFF', email: 'anna@booking.local', password: 'Staff123!' },
  { label: 'Admin', role: 'ADMIN', email: 'admin@booking.local', password: 'Admin123!' },
];

/** Where the demo backend keeps its data; bump the version when the stored shape changes. */
export const DEMO_STORAGE_KEY = 'booking-web:demo:v2';
