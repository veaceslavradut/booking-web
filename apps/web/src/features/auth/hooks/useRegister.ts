import { useCallback } from 'react';
import { useMutation } from 'urql';
import { toAppError } from '../../../lib/errors';
import { RegisterMutation } from '../api';
import { useAuth } from '../authContext';
import type { RegisterValues } from '../schemas';
import type { AuthResult } from './useLogin';

/** Registers a customer; the BFF signs the new account in. */
export function useRegister() {
  const { signIn } = useAuth();
  const [{ fetching }, executeRegister] = useMutation(RegisterMutation);

  const register = useCallback(
    async (input: RegisterValues): Promise<AuthResult> => {
      const result = await executeRegister({ input });
      if (result.error) return { ok: false, error: toAppError(result.error) };
      if (!result.data) {
        return {
          ok: false,
          error: { code: 'INTERNAL_SERVER_ERROR', message: 'Registration failed', fieldErrors: {} },
        };
      }
      signIn(result.data.register);
      return { ok: true, user: result.data.register };
    },
    [executeRegister, signIn],
  );

  return { register, fetching };
}
