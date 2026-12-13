import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { formatDateTime, formatTime } from '../../../lib/dates';
import { formatPrice } from '../../../lib/format';
import type { Booking } from '../types';
import styles from './BookingCard.module.css';
import { StatusBadge } from './StatusBadge';

interface BookingCardProps {
  booking: Booking;
  /** Offer "Pay now": the booking is unpaid and its hold is still valid. */
  canPay?: boolean;
  /** Omitted when the booking cannot be cancelled. */
  onCancel?: (booking: Booking) => void;
}

export function BookingCard({ booking, canPay = false, onCancel }: BookingCardProps) {
  const titleId = `booking-${booking.id}-title`;
  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h3 id={titleId} className={styles.title}>
          {booking.service.name}
        </h3>
        <StatusBadge status={booking.status} />
      </div>
      <p className={styles.when}>
        <time dateTime={booking.start}>{formatDateTime(booking.start)}</time>–
        <time dateTime={booking.end}>{formatTime(booking.end)}</time>
      </p>
      <p className={styles.meta}>
        with {booking.staff.fullName} · {formatPrice(booking.price, booking.currency)}
      </p>
      {canPay && booking.paymentDeadline && (
        <p className={styles.meta}>
          Pay by {formatTime(booking.paymentDeadline)} to keep this time.
        </p>
      )}
      {(canPay || onCancel) && (
        <div className={styles.actions}>
          {canPay && <ButtonLink to={`/bookings/${booking.id}/pay`}>Pay now</ButtonLink>}
          {onCancel && (
            <Button
              variant="secondary"
              aria-label={`Cancel ${booking.service.name} on ${formatDateTime(booking.start)}`}
              onClick={() => {
                onCancel(booking);
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
