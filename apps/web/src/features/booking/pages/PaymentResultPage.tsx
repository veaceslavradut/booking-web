import { Navigate, useSearchParams } from 'react-router';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { formatTime } from '../../../lib/dates';
import { BookingSummary } from '../components/BookingSummary';
import { StatusBadge } from '../components/StatusBadge';
import { useBooking } from '../hooks/useBooking';
import type { Booking } from '../types';
import styles from './BookingPages.module.css';

type Outcome = 'success' | 'cancelled';

/**
 * Where checkout sends the customer back: /payment/success?booking=7 or
 * /payment/cancelled?booking=7. Shows the booking's real status, not the URL's claim.
 */
/** Route components without props, for the router's lazy loading. */
export function PaymentSuccessPage() {
  return <PaymentResultPage outcome="success" />;
}

export function PaymentCancelledPage() {
  return <PaymentResultPage outcome="cancelled" />;
}

export function PaymentResultPage({ outcome }: { outcome: Outcome }) {
  const [params] = useSearchParams();
  const id = params.get('booking');
  const { booking, loading, error, polling, retry } = useBooking(id, {
    pollWhilePending: outcome === 'success',
  });

  if (!id) {
    return (
      <EmptyState
        title="No booking selected"
        message="Open your bookings to see their status."
        action={<ButtonLink to="/bookings">My bookings</ButtonLink>}
      />
    );
  }
  if (loading) return <LoadingState label="Loading your booking…" />;
  if (error) {
    return (
      <ErrorState title="Could not load the booking" message={error.message} onRetry={retry} />
    );
  }
  if (!booking) {
    return (
      <EmptyState
        title="Booking not found"
        message="It may belong to another account or no longer exist."
        action={<ButtonLink to="/bookings">My bookings</ButtonLink>}
      />
    );
  }

  if (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') {
    if (outcome === 'cancelled') {
      return <Navigate to={`/payment/success?booking=${booking.id}`} replace />;
    }
    return (
      <Result booking={booking} title="You're booked!">
        <Alert tone="success">Payment received. See you soon!</Alert>
        <div className={styles.actions}>
          <ButtonLink to="/bookings">My bookings</ButtonLink>
          <ButtonLink variant="secondary" to="/book">
            Book another
          </ButtonLink>
        </div>
      </Result>
    );
  }

  if (booking.status === 'CANCELLED') {
    return (
      <Result booking={booking} title="This booking was cancelled">
        <p className={styles.muted}>The slot was released. You can pick a new time.</p>
        <ButtonLink to={`/book?service=${booking.service.id}`}>Book again</ButtonLink>
      </Result>
    );
  }

  // PENDING_PAYMENT
  if (outcome === 'success' && polling) {
    return (
      <Result booking={booking} title="Confirming your payment…">
        <LoadingState label="Waiting for the payment provider…" />
      </Result>
    );
  }
  return (
    <Result
      booking={booking}
      title={outcome === 'success' ? 'Payment not confirmed yet' : 'Payment cancelled'}
    >
      <p className={styles.muted}>
        {outcome === 'success'
          ? 'We have not received the payment confirmation yet. If you paid, it can take a minute.'
          : 'No money was taken.'}
        {booking.paymentDeadline &&
          ` Your time is held until ${formatTime(booking.paymentDeadline)}.`}
      </p>
      <div className={styles.actions}>
        <ButtonLink to={`/bookings/${booking.id}/pay`}>Pay now</ButtonLink>
        {outcome === 'success' && (
          <Button variant="secondary" onClick={retry}>
            Check again
          </Button>
        )}
      </div>
    </Result>
  );
}

function Result({
  booking,
  title,
  children,
}: {
  booking: Booking;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.page}>
      <h1>{title}</h1>
      <div className={styles.card}>
        <BookingSummary
          serviceName={booking.service.name}
          staffName={booking.staff.fullName}
          start={booking.start}
          end={booking.end}
          price={booking.price}
          currency={booking.currency}
        >
          <div>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={booking.status} />
            </dd>
          </div>
        </BookingSummary>
        {children}
      </div>
    </div>
  );
}
