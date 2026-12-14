import { useCallback } from 'react';
import { useMutation } from 'urql';
import type { WorkingHoursInput } from '../../../gql/graphql';
import { toAppError, type AppError } from '../../../lib/errors';
import {
  CreateStaffMutation,
  DeactivateStaffMutation,
  ReplaceWorkingHoursMutation,
  UpdateStaffMutation,
} from '../api';
import type { CreateStaffValues, UpdateStaffValues } from '../schemas';
import type { AdminStaff } from '../types';

export type StaffResult = { member: AdminStaff; error: null } | { member: null; error: AppError };

function settle<T>(
  data: T | undefined,
  pick: (data: T) => AdminStaff,
  error: Parameters<typeof toAppError>[0],
): StaffResult {
  return data ? { member: pick(data), error: null } : { member: null, error: toAppError(error) };
}

/** Creates a staff member together with their STAFF sign-in. */
export function useCreateStaff() {
  const [{ fetching }, execute] = useMutation(CreateStaffMutation);
  const createStaff = useCallback(
    async (input: CreateStaffValues) => {
      const result = await execute({ input });
      return settle(result.data, (data) => data.createStaff, result.error);
    },
    [execute],
  );
  return { createStaff, creating: fetching };
}

/** Replaces name, active flag and services of a staff member. */
export function useUpdateStaff() {
  const [{ fetching }, execute] = useMutation(UpdateStaffMutation);
  const updateStaff = useCallback(
    async (id: string, input: UpdateStaffValues) => {
      const result = await execute({ id, input });
      return settle(result.data, (data) => data.updateStaff, result.error);
    },
    [execute],
  );
  return { updateStaff, updating: fetching };
}

/** Replaces the whole weekly schedule; days left out become days off. */
export function useReplaceWorkingHours() {
  const [{ fetching }, execute] = useMutation(ReplaceWorkingHoursMutation);
  const replaceWorkingHours = useCallback(
    async (staffId: string, days: WorkingHoursInput[]) => {
      const result = await execute({ staffId, days });
      return settle(result.data, (data) => data.replaceWorkingHours, result.error);
    },
    [execute],
  );
  return { replaceWorkingHours, saving: fetching };
}

/** Soft-deletes a staff member: hidden from customers, bookings and sign-in are kept. */
export function useDeactivateStaff() {
  const [{ fetching }, execute] = useMutation(DeactivateStaffMutation);
  const deactivateStaff = useCallback(
    async (id: string): Promise<AppError | null> => {
      // The mutation returns a Boolean, so tell the cache which cached queries it makes stale.
      const result = await execute({ id }, { additionalTypenames: ['Staff'] });
      return result.data ? null : toAppError(result.error);
    },
    [execute],
  );
  return { deactivateStaff, deactivating: fetching };
}
