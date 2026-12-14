import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { CheckboxField } from '../../../components/CheckboxField';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { serviceSchema, type ServiceFormInput, type ServiceValues } from '../schemas';
import type { AdminService } from '../types';
import styles from './AdminForm.module.css';

const FIELDS = ['name', 'description', 'durationMinutes', 'price'] as const;

interface ServiceFormProps {
  /** The service to edit; a new service when absent. */
  service: AdminService | null;
  onSubmit: (values: ServiceValues) => Promise<AppError | null>;
  cancelTo: string;
}

function toDefaults(service: AdminService | null): ServiceFormInput {
  return {
    name: service?.name ?? '',
    description: service?.description ?? '',
    durationMinutes: service?.durationMinutes ?? 30,
    price: service?.price ?? '',
    active: service?.active ?? true,
  };
}

export function ServiceForm({ service, onSubmit, cancelTo }: ServiceFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ServiceFormInput, unknown, ServiceValues>({
    resolver: zodResolver(serviceSchema),
    mode: 'onTouched',
    defaultValues: toDefaults(service),
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (!error) return;
    if (error.code === 'CONFLICT') {
      setError('name', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    if (!applyFieldErrors(error, FIELDS, setError)) setFormError(error.message);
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
      <TextField label="Name" error={errors.name?.message} {...register('name')} />
      <TextAreaField
        label="Description"
        hint="Optional. Shown to customers in the service list."
        error={errors.description?.message}
        {...register('description')}
      />
      <div className={styles.row}>
        <TextField
          label="Duration (minutes)"
          type="number"
          inputMode="numeric"
          min={5}
          max={480}
          step={5}
          error={errors.durationMinutes?.message}
          {...register('durationMinutes', { valueAsNumber: true })}
        />
        <TextField
          label="Price"
          inputMode="decimal"
          placeholder="30.00"
          error={errors.price?.message}
          {...register('price')}
        />
      </div>
      {service && (
        <CheckboxField
          label="Active"
          hint="Inactive services are hidden from customers; existing bookings are kept."
          {...register('active')}
        />
      )}
      <div className={styles.actions}>
        <Button type="submit" loading={isSubmitting}>
          {service ? 'Save changes' : 'Create service'}
        </Button>
        <ButtonLink to={cancelTo} variant="secondary">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
