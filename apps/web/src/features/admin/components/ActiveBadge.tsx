import styles from './ActiveBadge.module.css';

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span className={`${styles.badge} ${active ? styles.active : styles.inactive}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}
