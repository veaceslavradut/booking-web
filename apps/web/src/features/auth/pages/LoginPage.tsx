import { Link, useLocation } from 'react-router';
import { Alert } from '../../../components/Alert';
import { useToast } from '../../../components/toast/toastContext';
import { AuthCard } from '../components/AuthCard';
import { LoginForm } from '../components/LoginForm';
import { useLogin } from '../hooks/useLogin';

/** Router state other pages may pass to the sign-in page. */
export interface LoginLocationState {
  from?: string;
  notice?: string;
  email?: string;
}

function readState(state: unknown): LoginLocationState {
  if (typeof state !== 'object' || state === null) return {};
  const { from, notice, email } = state as Record<string, unknown>;
  return {
    ...(typeof from === 'string' ? { from } : {}),
    ...(typeof notice === 'string' ? { notice } : {}),
    ...(typeof email === 'string' ? { email } : {}),
  };
}

export function LoginPage() {
  const { login } = useLogin();
  const toast = useToast();
  const location = useLocation();
  const { notice, email, from } = readState(location.state);

  return (
    <AuthCard
      title="Sign in"
      subtitle="Book and manage your appointments."
      footer={
        <>
          New here?{' '}
          <Link to="/register" state={from ? { from } : undefined}>
            Create an account
          </Link>
        </>
      }
    >
      {notice && <Alert tone="info">{notice}</Alert>}
      <LoginForm
        defaultEmail={email}
        onSubmit={async (values) => {
          const result = await login(values);
          if (!result.ok) return result.error;
          // GuestOnly redirects as soon as the user is set.
          toast.show({ tone: 'success', message: `Welcome back, ${result.user.fullName}!` });
          return null;
        }}
      />
    </AuthCard>
  );
}
