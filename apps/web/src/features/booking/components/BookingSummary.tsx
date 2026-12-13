import type { ReactNode } from 'react';
import { formatDateTime, formatTime } from '../../../lib/dates';
import { formatPrice } from '../../../lib/format';
import styles from './BookingSummary.module.css';

interface BookingSummaryProps {
  serviceName: string;
  staffName: string;
  start: string;
  end: string;
  price: string;
  currency?: string;
  /** Extra rows, e.g. the status. */
  children?: ReactNode;
}

export function BookingSummary({
  serviceName,
  staffName,
  start,
  end,
  price,
  currency,
  children,
}: BookingSummaryProps) {
  return (
    <dl className={styles.summary}>
      <div>
        <dt>Service</dt>
        <dd>{serviceName}</dd>
      </div>
      <div>
        <dt>Specialist</dt>
        <dd>{staffName}</dd>
      </div>
      <div>
        <dt>When</dt>
        <dd>
          {formatDateTime(start)}–{formatTime(end)}
        </dd>
      </div>
      <div>
        <dt>Price</dt>
        <dd>{formatPrice(price, currency)}</dd>
      </div>
      {children}
    </dl>
  );
}
