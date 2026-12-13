import { Link, useLocation, useNavigate } from 'react-router';
import { useToast } from '../../../components/toast/toastContext';
import { AuthCard } from '../components/AuthCard';
import { RegisterForm } from '../components/RegisterForm';
import { useRegister } from '../hooks/useRegister';
import type { LoginLocationState } from './LoginPage';

export function RegisterPage() {
  const { register } = useRegister();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <AuthCard
      title="Create an account"
      subtitle="Book services in a few clicks."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state as unknown}>
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm
        onSubmit={async (values) => {
          const result = await register(values);
          if (result.ok) {
            toast.show({ tone: 'success', message: `Welcome, ${result.user.fullName}!` });
            return null;
          }
          if (result.error.code === 'SIGN_IN_REQUIRED') {
            const state: LoginLocationState = { notice: result.error.message, email: values.email };
            void navigate('/login', { replace: true, state });
            return null;
          }
          return result.error;
        }}
      />
    </AuthCard>
  );
}
