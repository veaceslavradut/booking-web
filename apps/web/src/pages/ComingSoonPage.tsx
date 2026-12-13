import { EmptyState } from '../components/PageState';
import styles from './ComingSoonPage.module.css';

/** Placeholder for screens built in later steps. */
export function ComingSoonPage({ title }: { title: string }) {
  return (
    <section aria-labelledby="page-title" className={styles.page}>
      <h1 id="page-title">{title}</h1>
      <EmptyState title="Coming soon" message="This screen is built in the next iteration." />
    </section>
  );
}
