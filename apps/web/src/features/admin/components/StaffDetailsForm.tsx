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
  /** The service catalog, inactive services included. */
  services: readonly { id: string; name: string; active: boolean }[];
  onSubmit: (values: UpdateStaffValues) => Promise<AppError | null>;
}

export function StaffDetailsForm({ member, services, onSubmit }: StaffDetailsFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  // booking-api only lets you assign active services.
  const assignable = services.filter((service) => service.active);
  const inactive = new Set(services.filter((service) => !service.active).map(({ id }) => id));
  // Services deactivated since they were assigned cannot be sent back; saving drops them.
  // Services missing from the loaded catalog page are kept as they are.
  const dropped = member.services.filter((service) => inactive.has(service.id));
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateStaffValues>({
    resolver: zodResolver(updateStaffSchema),
    mode: 'onTouched',
    defaultValues: {
      fullName: member.fullName,
      active: member.active,
      serviceIds: member.services.map((service) => service.id).filter((id) => !inactive.has(id)),
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (!error) {
      // The saved details are the new baseline.
      reset(values);
      return;
    }
    if (!applyFieldErrors(error, ['fullName', 'serviceIds'], setError)) {
      setFormError(error.message);
    }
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
            services={assignable}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            hint={
              dropped.length > 0
                ? `No longer offered, removed when you save: ${dropped.map((service) => service.name).join(', ')}.`
                : undefined
            }
            error={errors.serviceIds?.message}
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
