import type { ReactNode } from 'react';
import styles from './ChoiceGroup.module.css';

export interface Choice {
  value: string;
  label: ReactNode;
  /** Secondary line, e.g. a duration or price. */
  hint?: ReactNode;
}

interface ChoiceGroupProps {
  legend: ReactNode;
  name: string;
  choices: readonly Choice[];
  value: string | null;
  onChange: (value: string) => void;
  layout?: 'cards' | 'chips';
}

/**
 * A native radio group styled as cards or chips: arrow keys move the selection and screen
 * readers announce "radio button, 2 of 5" without extra ARIA.
 */
export function ChoiceGroup({
  legend,
  name,
  choices,
  value,
  onChange,
  layout = 'chips',
}: ChoiceGroupProps) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={layout === 'cards' ? styles.cards : styles.chips}>
        {choices.map((choice) => (
          <label key={choice.value} className={styles.choice}>
            <input
              type="radio"
              className={styles.input}
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => {
                onChange(choice.value);
              }}
            />
            <span className={styles.face}>
              <span className={styles.label}>{choice.label}</span>
              {choice.hint && <span className={styles.hint}>{choice.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
