import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import type { AppError } from '../../../lib/errors';
import { workingHoursSchema, type WorkingHoursValues } from '../schemas';
import type { WorkingHours } from '../types';
import { DAY_NAMES, toWorkingHoursForm } from '../workingHours';
import formStyles from './AdminForm.module.css';
import styles from './WorkingHoursForm.module.css';

interface WorkingHoursFormProps {
  hours: readonly WorkingHours[];
  onSubmit: (values: WorkingHoursValues) => Promise<AppError | null>;
  /** IANA zone the hours are in, for the hint. */
  timeZone?: string | null | undefined;
}

/** The weekly schedule: per day, a day off or one working interval. */
export function WorkingHoursForm({ hours, onSubmit, timeZone }: WorkingHoursFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<WorkingHoursValues>({
    resolver: zodResolver(workingHoursSchema),
    defaultValues: toWorkingHoursForm(hours),
  });
  const days = useWatch({ control, name: 'days' });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const error = await onSubmit(values);
    if (error) {
      setFormError(error.message);
      return;
    }
    // The saved schedule is the new baseline.
    reset(values);
  });

  return (
    <form
      className={formStyles.form}
      noValidate
      aria-labelledby="working-hours"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <h2 id="working-hours">Working hours</h2>
      <p className={formStyles.hint}>
        Customers can book within these hours
        {timeZone ? ` (salon time, ${timeZone})` : ' (salon time)'}. Unchecked days are days off.
      </p>
      {formError && <Alert tone="error">{formError}</Alert>}
      <ul className={styles.days}>
        {days.map((day, index) => {
          const name = DAY_NAMES[day.dayOfWeek].long;
          const rowErrors = errors.days?.[index];
          const errorId = `hours-${day.dayOfWeek}-error`;
          const message = rowErrors?.startTime?.message ?? rowErrors?.endTime?.message;
          return (
            <li key={day.dayOfWeek} className={styles.day}>
              <label className={styles.works}>
                <input type="checkbox" {...register(`days.${index}.works`)} />
                <span>{name}</span>
              </label>
              {day.works ? (
                <div className={styles.times}>
                  <input
                    type="time"
                    className={styles.time}
                    aria-label={`${name} start`}
                    aria-invalid={rowErrors?.startTime ? true : undefined}
                    aria-describedby={message ? errorId : undefined}
                    {...register(`days.${index}.startTime`)}
                  />
                  <span aria-hidden="true">–</span>
                  <input
                    type="time"
                    className={styles.time}
                    aria-label={`${name} end`}
                    aria-invalid={rowErrors?.endTime ? true : undefined}
                    aria-describedby={message ? errorId : undefined}
                    {...register(`days.${index}.endTime`)}
                  />
                </div>
              ) : (
                <span className={styles.off}>Day off</span>
              )}
              {day.works && message && (
                <p id={errorId} className={`${formStyles.error} ${styles.message}`}>
                  {message}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <div className={formStyles.actions}>
        <Button type="submit" loading={isSubmitting} disabled={!isDirty || isSubmitting}>
          Save working hours
        </Button>
      </div>
    </form>
  );
}
