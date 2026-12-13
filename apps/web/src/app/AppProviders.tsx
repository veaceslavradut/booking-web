import type { ReactNode } from 'react';
import type { Client } from 'urql';
import { ToastProvider } from '../components/toast/ToastProvider';
import { AuthProvider } from '../features/auth/AuthProvider';
import type { UrqlClientOptions } from './urqlClient';

interface AppProvidersProps {
  children: ReactNode;
  createClient?: (options: UrqlClientOptions) => Client;
}

export function AppProviders({ children, createClient }: AppProvidersProps) {
  return (
    <ToastProvider>
      <AuthProvider {...(createClient ? { createClient } : {})}>{children}</AuthProvider>
    </ToastProvider>
  );
}
