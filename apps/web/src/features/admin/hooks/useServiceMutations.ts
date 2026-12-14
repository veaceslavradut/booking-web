import { useCallback } from 'react';
import { useMutation } from 'urql';
import { toAppError, type AppError } from '../../../lib/errors';
import { CreateServiceMutation, DeactivateServiceMutation, UpdateServiceMutation } from '../api';
import type { ServiceValues } from '../schemas';
import type { AdminService } from '../types';

export type ServiceResult =
  { service: AdminService; error: null } | { service: null; error: AppError };

function toInput(values: ServiceValues) {
  return { ...values, description: values.description || null };
}

/** Creates a service, or replaces one when `id` is given. */
export function useSaveService() {
  const [create, executeCreate] = useMutation(CreateServiceMutation);
  const [update, executeUpdate] = useMutation(UpdateServiceMutation);

  const saveService = useCallback(
    async (id: string | null, values: ServiceValues): Promise<ServiceResult> => {
      const input = toInput(values);
      if (id === null) {
        const result = await executeCreate({ input });
        if (result.data) return { service: result.data.createService, error: null };
        return { service: null, error: toAppError(result.error) };
      }
      const result = await executeUpdate({ id, input });
      if (result.data) return { service: result.data.updateService, error: null };
      return { service: null, error: toAppError(result.error) };
    },
    [executeCreate, executeUpdate],
  );

  return { saveService, saving: create.fetching || update.fetching };
}

/** Soft-deletes a service: existing bookings keep it, new ones cannot use it. */
export function useDeactivateService() {
  const [{ fetching }, execute] = useMutation(DeactivateServiceMutation);

  const deactivateService = useCallback(
    async (id: string): Promise<AppError | null> => {
      // The mutation returns a Boolean, so tell the cache which cached queries it makes stale.
      const result = await execute({ id }, { additionalTypenames: ['Service'] });
      return result.data ? null : toAppError(result.error);
    },
    [execute],
  );

  return { deactivateService, deactivating: fetching };
}
