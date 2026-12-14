import type { AdminServiceFieldsFragment, AdminStaffFieldsFragment } from '../../gql/graphql';

export type AdminService = AdminServiceFieldsFragment;
export type AdminStaff = AdminStaffFieldsFragment;
export type WorkingHours = AdminStaff['workingHours'][number];
