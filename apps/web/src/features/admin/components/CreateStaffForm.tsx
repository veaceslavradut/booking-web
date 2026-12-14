import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { TextField } from '../../../components/TextField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { createStaffSchema, type CreateStaffValues } from '../schemas';
import styles from './AdminForm.module.css';
import { ServiceChecklist } from './ServiceChecklist';

interface CreateStaffFormProps {
  services: readonly { id: string; name: string }[];
  onSubmit: (values: CreateStaffValues) => Promise<AppError | null>;
  cancelTo: string;
}

export function CreateStaffForm({ services, onSubmit, cancelTo }: CreateStaffFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateStaffValues>({
    resolver: zodResolver(createStaffSchema),
    mode: 'onTouched',
    defaultValues: { fullName: '', email: '', password: '', serviceIds: [] },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (!error) return;
    if (error.code === 'CONFLICT') {
      setError('email', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    if (!applyFieldErrors(error, ['fullName', 'email', 'password', 'serviceIds'], setError)) {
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
        autoComplete="off"
        error={errors.fullName?.message}
        {...register('fullName')}
      />
      <TextField
        label="Email"
        type="email"
        autoComplete="off"
        hint="They sign in with this email to see their schedule."
        error={errors.email?.message}
        {...register('email')}
      />
      <TextField
        label="Initial password"
        type="password"
        autoComplete="new-password"
        hint="8 to 72 characters. Share it with them securely."
        error={errors.password?.message}
        {...register('password')}
      />
      <Controller
        control={control}
        name="serviceIds"
        render={({ field }) => (
          <ServiceChecklist
            services={services}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.serviceIds?.message}
          />
        )}
      />
      <div className={styles.actions}>
        <Button type="submit" loading={isSubmitting}>
          Add staff member
        </Button>
        <ButtonLink to={cancelTo} variant="secondary">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
