import { useMemo, useRef, useState } from 'react';
import { Alert } from '../../../components/Alert';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { formatDateTime } from '../../../lib/dates';
import { formatPrice } from '../../../lib/format';
import { useNow } from '../../../lib/useNow';
import { canPay, isCancellable, splitBookings } from '../bookingRules';
import { BookingCard } from '../components/BookingCard';
import { useCancelBooking } from '../hooks/useCancelBooking';
import { MY_BOOKINGS_LIMIT, useMyBookings } from '../hooks/useMyBookings';
import type { Booking } from '../types';
import styles from './MyBookingsPage.module.css';

export function MyBookingsPage() {
  const { bookings: loaded, total, loading, error, refresh } = useMyBookings();
  const { cancelBooking, cancelling } = useCancelBooking();
  const toast = useToast();
  const now = useNow();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  // After an attempt the card may move to "Past" or lose its button: focus the title instead.
  const [attempted, setAttempted] = useState(false);
  // Bookings changed on this page, shown at once instead of after the list is fetched again.
  const [updated, setUpdated] = useState<Record<string, Booking>>({});
  const bookings = useMemo(
    () => loaded.map((booking) => updated[booking.id] ?? booking),
    [loaded, updated],
  );
  const { upcoming, past } = splitBookings(bookings, now);

  function openCancel(booking: Booking) {
    setAttempted(false);
    setToCancel(booking);
  }

  async function confirmCancel() {
    if (!toCancel) return;
    const wasPaid = toCancel.status === 'CONFIRMED';
    const result = await cancelBooking(toCancel.id);
    setAttempted(true);
    setToCancel(null);
    if (result.error) {
      toast.show({ tone: 'error', message: result.error.message });
      refresh();
      return;
    }
    const cancelled = result.booking;
    setUpdated((current) => ({ ...current, [cancelled.id]: cancelled }));
    toast.show({
      tone: 'success',
      // The list may predate a payment, so an "unpaid" booking may in fact be refunded too.
      message: wasPaid
        ? `Booking cancelled. ${formatPrice(cancelled.price, cancelled.currency)} will be refunded.`
        : 'Booking cancelled. Any payment made will be refunded.',
    });
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 ref={titleRef} tabIndex={-1}>
          My bookings
        </h1>
        <ButtonLink to="/book">Book an appointment</ButtonLink>
      </header>

      {loading && <LoadingState label="Loading your bookings…" />}
      {error && bookings.length === 0 && (
        <ErrorState
          title="Could not load your bookings"
          message={error.message}
          onRetry={refresh}
        />
      )}
      {error && bookings.length > 0 && (
        <Alert tone="error">Could not refresh your bookings: {error.message}</Alert>
      )}
      {!loading && !error && bookings.length === 0 && (
        <EmptyState
          title="No bookings yet"
          message="When you book an appointment, it shows up here."
          action={<ButtonLink to="/book">Book your first appointment</ButtonLink>}
        />
      )}

      {bookings.length > 0 && (
        <>
          <section aria-labelledby="upcoming-title" className={styles.section}>
            <h2 id="upcoming-title">Upcoming</h2>
            {upcoming.length === 0 ? (
              <p className={styles.muted}>No upcoming appointments.</p>
            ) : (
              <ul className={styles.list}>
                {upcoming.map((booking) => (
                  <li key={booking.id}>
                    <BookingCard
                      booking={booking}
                      canPay={canPay(booking, now)}
                      {...(isCancellable(booking, now) ? { onCancel: openCancel } : {})}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="past-title" className={styles.section}>
            <h2 id="past-title">Past and cancelled</h2>
            {past.length === 0 ? (
              <p className={styles.muted}>Nothing here yet.</p>
            ) : (
              <ul className={styles.list}>
                {past.map((booking) => (
                  <li key={booking.id}>
                    <BookingCard booking={booking} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {total > MY_BOOKINGS_LIMIT && (
            <p className={styles.muted}>Showing your latest {MY_BOOKINGS_LIMIT} bookings.</p>
          )}
        </>
      )}

      <ConfirmDialog
        open={toCancel !== null}
        onOpenChange={(open) => {
          if (!open) setToCancel(null);
        }}
        title="Cancel this booking?"
        description={
          toCancel && (
            <>
              <p>
                {toCancel.service.name} with {toCancel.staff.fullName} on{' '}
                {formatDateTime(toCancel.start)}.
              </p>
              <p>
                {toCancel.status === 'CONFIRMED'
                  ? `You will get a full refund of ${formatPrice(toCancel.price, toCancel.currency)}.`
                  : 'The time will be released for other customers. If you have just paid, the payment will be refunded.'}
              </p>
            </>
          )
        }
        cancelLabel="Keep booking"
        confirmLabel="Cancel booking"
        confirming={cancelling}
        fallbackFocus={titleRef}
        returnFocusToOpener={!attempted}
        onConfirm={() => {
          void confirmCancel();
        }}
      />
    </div>
  );
}
