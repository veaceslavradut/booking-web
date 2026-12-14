import { useId } from 'react';
import { CheckboxField } from '../../../components/CheckboxField';
import styles from './AdminForm.module.css';

interface ServiceChecklistProps {
  /** Services that can be assigned: booking-api accepts active ones only. */
  services: readonly { id: string; name: string }[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  hint?: string | undefined;
  error?: string | undefined;
}

/** "Services provided": one checkbox per service, in a labelled group. */
export function ServiceChecklist({
  services,
  value,
  onChange,
  onBlur,
  hint,
  error,
}: ServiceChecklistProps) {
  const id = useId();
  const emptyId = `${id}-empty`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [
    services.length === 0 ? emptyId : null,
    hint ? hintId : null,
    error ? errorId : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' ');

  return (
    <fieldset
      className={styles.fieldset}
      aria-describedby={describedBy || undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className={styles.legend}>Services provided</legend>
      {services.length === 0 && (
        <p id={emptyId} className={styles.hint}>
          There are no active services to assign yet.
        </p>
      )}
      {services.map((service) => (
        <CheckboxField
          key={service.id}
          label={service.name}
          checked={value.includes(service.id)}
          onBlur={onBlur}
          onChange={(event) => {
            onChange(
              event.target.checked
                ? [...value, service.id]
                : value.filter((serviceId) => serviceId !== service.id),
            );
          }}
        />
      ))}
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
