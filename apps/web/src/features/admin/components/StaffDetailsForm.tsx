import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { CheckboxField } from '../../../components/CheckboxField';
import { TextField } from '../../../components/TextField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { updateStaffSchema, type UpdateStaffValues } from '../schemas';
import type { AdminStaff } from '../types';
import styles from './AdminForm.module.css';
import { ServiceChecklist } from './ServiceChecklist';

interface StaffDetailsFormProps {
  member: AdminStaff;
  /** Active services: the only ones booking-api lets you assign. */
  services: readonly { id: string; name: string }[];
  onSubmit: (values: UpdateStaffValues) => Promise<AppError | null>;
}

export function StaffDetailsForm({ member, services, onSubmit }: StaffDetailsFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const assignable = new Set(services.map((service) => service.id));
  // Services deactivated since they were assigned cannot be sent back; saving drops them.
  const dropped = member.services.filter((service) => !assignable.has(service.id));
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UpdateStaffValues>({
    resolver: zodResolver(updateStaffSchema),
    mode: 'onTouched',
    defaultValues: {
      fullName: member.fullName,
      active: member.active,
      serviceIds: member.services.map((service) => service.id).filter((id) => assignable.has(id)),
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (error && !applyFieldErrors(error, ['fullName'], setError)) setFormError(error.message);
  });

  return (
    <form
      className={styles.form}
      noValidate
      aria-labelledby="staff-details"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <h2 id="staff-details">Details</h2>
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField label="Full name" error={errors.fullName?.message} {...register('fullName')} />
      <CheckboxField
        label="Active"
        hint="Inactive staff are hidden from customers; their bookings and sign-in are kept."
        {...register('active')}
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
            hint={
              dropped.length > 0
                ? `No longer offered, removed when you save: ${dropped.map((service) => service.name).join(', ')}.`
                : undefined
            }
          />
        )}
      />
      <div className={styles.actions}>
        <Button type="submit" loading={isSubmitting}>
          Save details
        </Button>
      </div>
    </form>
  );
}
