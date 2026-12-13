import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { TextField } from '../../../components/TextField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { registerSchema, type RegisterValues } from '../schemas';
import styles from './AuthForm.module.css';

interface RegisterFormProps {
  onSubmit: (values: RegisterValues) => Promise<AppError | null>;
}

export function RegisterForm({ onSubmit }: RegisterFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (!error) return;
    if (error.code === 'CONFLICT') {
      setError('email', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    if (!applyFieldErrors(error, ['fullName', 'email', 'password'], setError)) {
      setFormError(error.message);
    }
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
        label="Full name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...register('fullName')}
      />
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
        autoComplete="new-password"
        hint="8 to 72 characters."
        error={errors.password?.message}
        {...register('password')}
      />
      <Button type="submit" loading={isSubmitting} fullWidth>
        Create account
      </Button>
    </form>
  );
}
