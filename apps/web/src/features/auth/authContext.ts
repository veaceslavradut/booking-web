import { createContext, useContext } from 'react';
import type { AppError } from '../../lib/errors';
import type { SessionUser } from './types';

export type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'ready'; user: SessionUser | null }
  | { status: 'error'; user: null; error: AppError };

export type AuthContextValue = AuthState & {
  /** Reloads the session after a failed check. */
  retry: () => void;
  /** Starts a fresh client session for a user returned by login/register. */
  signIn: (user: SessionUser) => void;
  /** Ends the session on the BFF. Resolves to an error if that failed. */
  signOut: () => Promise<AppError | null>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
