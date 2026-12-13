import { useCallback } from 'react';
import { useMutation } from 'urql';
import { toAppError, type AppError } from '../../../lib/errors';
import { LoginMutation } from '../api';
import { useAuth } from '../authContext';
import type { LoginValues } from '../schemas';
import type { SessionUser } from '../types';

export type AuthResult = { ok: true; user: SessionUser } | { ok: false; error: AppError };

export function useLogin() {
  const { signIn } = useAuth();
  const [{ fetching }, executeLogin] = useMutation(LoginMutation);

  const login = useCallback(
    async (input: LoginValues): Promise<AuthResult> => {
      const result = await executeLogin({ input });
      if (result.error) return { ok: false, error: toAppError(result.error) };
      if (!result.data) {
        return {
          ok: false,
          error: { code: 'INTERNAL_SERVER_ERROR', message: 'Sign-in failed', fieldErrors: {} },
        };
      }
      signIn(result.data.login);
      return { ok: true, user: result.data.login };
    },
    [executeLogin, signIn],
  );

  return { login, fetching };
}
