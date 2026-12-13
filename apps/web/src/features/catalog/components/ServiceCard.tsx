import { Link } from 'react-router';
import type { ServicesQuery } from '../../../gql/graphql';
import { formatDuration, formatPrice } from '../../../lib/format';
import styles from './ServiceCard.module.css';

type Service = ServicesQuery['services']['items'][number];

export function ServiceCard({ service }: { service: Service }) {
  return (
    <article className={styles.card}>
      <h3 className={styles.name}>{service.name}</h3>
      {service.description && <p className={styles.description}>{service.description}</p>}
      <dl className={styles.meta}>
        <div>
          <dt className="visually-hidden">Duration</dt>
          <dd>{formatDuration(service.durationMinutes)}</dd>
        </div>
        <div>
          <dt className="visually-hidden">Price</dt>
          <dd className={styles.price}>{formatPrice(service.price)}</dd>
        </div>
      </dl>
      <Link
        className={styles.book}
        to={`/book?service=${service.id}`}
        aria-label={`Book ${service.name}`}
      >
        Book
      </Link>
    </article>
  );
}
