import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Provider as UrqlProvider, type Client } from 'urql';
import { createUrqlClient, type UrqlClientOptions } from '../../app/urqlClient';
import { useToast } from '../../components/toast/toastContext';
import { config } from '../../config';
import { toAppError } from '../../lib/errors';
import { LogoutMutation, MeQuery } from './api';
import { AuthContext, type AuthContextValue, type AuthState } from './authContext';
import type { SessionUser } from './types';

const SESSION_EXPIRED = 'session-expired';

interface Session {
  client: Client;
  /** Ask the BFF who is signed in. False right after sign-in/out, when the answer is known. */
  verify: boolean;
}

interface AuthProviderProps {
  children: ReactNode;
  /** Injection point for tests. */
  createClient?: (options: UrqlClientOptions) => Client;
}

/**
 * Owns the urql client and the current user. Every sign-in and sign-out starts a new client,
 * so no cached data of one user is ever shown to the next.
 */
export function AuthProvider({ children, createClient = createUrqlClient }: AuthProviderProps) {
  const toast = useToast();
  // Clients report expired sessions through this target, naming themselves in the event so
  // that late errors from a replaced client are ignored. An effect below reacts to it.
  const [sessionEvents] = useState(() => new EventTarget());
  const makeClient = useCallback(() => {
    const client: Client = createClient({
      url: config.graphqlUrl,
      onUnauthenticated: () => {
        sessionEvents.dispatchEvent(new CustomEvent<Client>(SESSION_EXPIRED, { detail: client }));
      },
    });
    return client;
  }, [createClient, sessionEvents]);
  const [session, setSession] = useState<Session>(() => ({ client: makeClient(), verify: true }));
  const { client } = session;
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  const userRef = useRef<SessionUser | null>(null);
  const clientRef = useRef(client);

  // Layout effect: the refs match the committed state before any other code runs. A passive
  // effect could lag behind the screen, and an expiry event in that gap would be ignored.
  useLayoutEffect(() => {
    userRef.current = state.user;
    clientRef.current = client;
  }, [state.user, client]);

  useEffect(() => {
    if (!session.verify) return;
    let active = true;
    void session.client
      .query(MeQuery, {}, { requestPolicy: 'network-only' })
      .toPromise()
      .then((result) => {
        if (!active) return;
        setState(
          result.error
            ? { status: 'error', user: null, error: toAppError(result.error) }
            : { status: 'ready', user: result.data?.me ?? null },
        );
      });
    return () => {
      active = false;
    };
  }, [session]);

  const resetSession = useCallback(
    (user: SessionUser | null) => {
      const next = makeClient();
      clientRef.current = next;
      setSession({ client: next, verify: false });
      setState({ status: 'ready', user });
    },
    [makeClient],
  );

  useEffect(() => {
    const onExpired = (event: Event) => {
      const source = event instanceof CustomEvent ? (event.detail as unknown) : null;
      if (source !== clientRef.current || !userRef.current) return;
      userRef.current = null;
      toast.show({ tone: 'info', message: 'Your session has expired. Please sign in again.' });
      resetSession(null);
    };
    sessionEvents.addEventListener(SESSION_EXPIRED, onExpired);
    return () => {
      sessionEvents.removeEventListener(SESSION_EXPIRED, onExpired);
    };
  }, [resetSession, sessionEvents, toast]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      retry: () => {
        setState({ status: 'loading', user: null });
        setSession((current) => ({ client: current.client, verify: true }));
      },
      signIn: (user) => {
        resetSession(user);
      },
      signOut: async () => {
        const result = await client.mutation(LogoutMutation, {}).toPromise();
        if (result.error) return toAppError(result.error);
        resetSession(null);
        return null;
      },
    }),
    [state, client, resetSession],
  );

  return (
    <AuthContext value={value}>
      <UrqlProvider value={client}>{children}</UrqlProvider>
    </AuthContext>
  );
}
