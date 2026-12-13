import styles from './Spinner.module.css';

interface SpinnerProps {
  size?: 'sm' | 'md';
  /** Text for screen readers; omit when a surrounding element already announces the state. */
  label?: string;
}

export function Spinner({ size = 'md', label }: SpinnerProps) {
  return (
    <span className={`${styles.spinner} ${styles[size]}`} role={label ? 'status' : undefined}>
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}
