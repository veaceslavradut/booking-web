import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { TextField } from '../../../components/TextField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { loginSchema, type LoginValues } from '../schemas';
import styles from './AuthForm.module.css';

// booking-api's seeded demo users. Gated on statically replaced env values, so production
// builds outside demo mode drop the credentials from the bundle.
const DEMO_ACCOUNTS =
  import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'
    ? [
        { label: 'Customer', email: 'customer@booking.local', password: 'Customer123!' },
        { label: 'Admin', email: 'admin@booking.local', password: 'Admin123!' },
      ]
    : [];

interface LoginFormProps {
  /** Resolves to an error to show, or null on success. */
  onSubmit: (values: LoginValues) => Promise<AppError | null>;
  defaultEmail?: string | undefined;
}

export function LoginForm({ onSubmit, defaultEmail = '' }: LoginFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: defaultEmail, password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (!error) return;
    if (!applyFieldErrors(error, ['email', 'password'], setError)) setFormError(error.message);
  });

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" loading={isSubmitting} fullWidth>
        Sign in
      </Button>
      {DEMO_ACCOUNTS.length > 0 && (
        <div className={styles.demo}>
          <p className={styles.demoTitle}>Demo accounts</p>
          <div className={styles.demoButtons}>
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setValue('email', account.email, { shouldValidate: true });
                  setValue('password', account.password, { shouldValidate: true });
                }}
              >
                Use {account.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
