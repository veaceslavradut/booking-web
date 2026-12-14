import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import type { AppError } from '../../../lib/errors';
import { workingHoursSchema, type WorkingHoursValues } from '../schemas';
import type { WorkingHours } from '../types';
import { DAY_NAMES, mapHoursFieldErrors, toWorkingHoursForm } from '../workingHours';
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
  const [triedEmptySave, setTriedEmptySave] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<WorkingHoursValues>({
    resolver: zodResolver(workingHoursSchema),
    mode: 'onTouched',
    defaultValues: toWorkingHoursForm(hours),
  });
  const days = useWatch({ control, name: 'days' });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    // The button stays focusable; with nothing changed it only says so.
    if (!isDirty) {
      setTriedEmptySave(true);
      return;
    }
    const error = await onSubmit(values);
    if (error) {
      const mapped = mapHoursFieldErrors(error.fieldErrors, values);
      mapped.errors.forEach(({ row, field, message }, index) => {
        setError(`days.${row}.${field}`, { type: 'server', message }, { shouldFocus: index === 0 });
      });
      if (mapped.errors.length === 0 || mapped.unmatched) setFormError(error.message);
      return;
    }
    // The saved schedule is the new baseline.
    reset(values);
    setTriedEmptySave(false);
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
          const startError = day.works ? rowErrors?.startTime?.message : undefined;
          const endError = day.works ? rowErrors?.endTime?.message : undefined;
          const startErrorId = `hours-${day.dayOfWeek}-start-error`;
          const endErrorId = `hours-${day.dayOfWeek}-end-error`;
          return (
            <li key={day.dayOfWeek} className={styles.row}>
              <div role="group" aria-label={name} className={styles.day}>
                <label className={styles.works}>
                  <input
                    type="checkbox"
                    aria-label={`Works on ${name}`}
                    {...register(`days.${index}.works`)}
                  />
                  <span aria-hidden="true">{name}</span>
                </label>
                {day.works ? (
                  <div className={styles.times}>
                    <input
                      type="time"
                      className={styles.time}
                      aria-label={`${name} start`}
                      aria-invalid={startError ? true : undefined}
                      aria-describedby={startError ? startErrorId : undefined}
                      {...register(`days.${index}.startTime`)}
                    />
                    <span aria-hidden="true">–</span>
                    <input
                      type="time"
                      className={styles.time}
                      aria-label={`${name} end`}
                      aria-invalid={endError ? true : undefined}
                      aria-describedby={endError ? endErrorId : undefined}
                      {...register(`days.${index}.endTime`)}
                    />
                  </div>
                ) : (
                  <span className={styles.off}>Day off</span>
                )}
                {startError && (
                  <p id={startErrorId} className={`${formStyles.error} ${styles.message}`}>
                    {startError}
                  </p>
                )}
                {endError && (
                  <p id={endErrorId} className={`${formStyles.error} ${styles.message}`}>
                    {endError}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className={formStyles.actions}>
        <Button type="submit" loading={isSubmitting}>
          Save working hours
        </Button>
        <p role="status" className={formStyles.hint}>
          {triedEmptySave && !isDirty ? 'No changes to save.' : ''}
        </p>
      </div>
    </form>
  );
}
