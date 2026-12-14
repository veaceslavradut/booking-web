import { CheckboxField } from '../../../components/CheckboxField';
import styles from './AdminForm.module.css';

interface ServiceChecklistProps {
  /** Services that can be assigned: booking-api accepts active ones only. */
  services: readonly { id: string; name: string }[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  hint?: string | undefined;
}

/** "Services provided": one checkbox per service, in a labelled group. */
export function ServiceChecklist({
  services,
  value,
  onChange,
  onBlur,
  hint,
}: ServiceChecklistProps) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Services provided</legend>
      {services.length === 0 && (
        <p className={styles.hint}>There are no active services to assign yet.</p>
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
                : value.filter((id) => id !== service.id),
            );
          }}
        />
      ))}
      {hint && <p className={styles.hint}>{hint}</p>}
    </fieldset>
  );
}
