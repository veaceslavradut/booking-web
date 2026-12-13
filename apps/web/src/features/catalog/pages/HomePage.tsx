import { Link } from 'react-router';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useAuth } from '../../auth/authContext';
import { ServiceCard } from '../components/ServiceCard';
import { useServices } from '../hooks/useServices';
import styles from './HomePage.module.css';

export function HomePage() {
  const { services, loading, error, retry } = useServices();
  const { user } = useAuth();

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <h1>Book your next appointment in a minute</h1>
        <p>Pick a service, choose a time that suits you and pay online. No phone calls.</p>
        {(!user || user.role === 'CUSTOMER') && (
          <div className={styles.actions}>
            <Link className={styles.primaryLink} to="/book">
              Book now
            </Link>
            {!user && (
              <Link className={styles.secondaryLink} to="/login">
                Sign in
              </Link>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="services-title" className={styles.section}>
        <h2 id="services-title">Services</h2>
        {loading && <LoadingState label="Loading services…" />}
        {error && (
          <ErrorState title="Could not load services" message={error.message} onRetry={retry} />
        )}
        {!loading && !error && services.length === 0 && (
          <EmptyState
            title="No services yet"
            message="The salon has not published any services. Please check back soon."
          />
        )}
        {services.length > 0 && (
          <ul className={styles.grid}>
            {services.map((service) => (
              <li key={service.id}>
                <ServiceCard service={service} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
