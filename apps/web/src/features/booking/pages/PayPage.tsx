import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { formatTime } from '../../../lib/dates';
import { formatPrice } from '../../../lib/format';
import { redirectTo } from '../../../lib/navigation';
import { BookingSummary } from '../components/BookingSummary';
import { useBooking } from '../hooks/useBooking';
import { useCheckout, type Checkout } from '../hooks/useCheckout';
import type { Booking } from '../types';
import styles from './BookingPages.module.css';

export function PayPage() {
  const { id = '' } = useParams();
  const { booking, loading, error, retry } = useBooking(id);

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
        action={<ButtonLink to="/book">Book an appointment</ButtonLink>}
      />
    );
  }
  if (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') {
    return <Navigate to={`/payment/success?booking=${booking.id}`} replace />;
  }
  if (booking.status === 'CANCELLED') {
    return (
      <EmptyState
        title="This booking was cancelled"
        message="The slot was released, for example because it was not paid in time."
        action={<ButtonLink to={`/book?service=${booking.service.id}`}>Book again</ButtonLink>}
      />
    );
  }
  return <PaymentPanel booking={booking} onStale={retry} />;
}

function PaymentPanel({ booking, onStale }: { booking: Booking; onStale: () => void }) {
  const navigate = useNavigate();
  const { startCheckout, payWithFakeProvider, starting, paying } = useCheckout(booking.id);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  // Coming back from Stripe with the Back button restores this page from the back/forward
  // cache with its old state; re-enable the button.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRedirecting(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  // Opening a checkout extends the hold until the checkout page expires.
  const heldUntil = checkout?.expiresAt ?? booking.paymentDeadline;

  async function pay() {
    setError(null);
    const result = await startCheckout();
    if (result.error) {
      setError(result.error.message);
      if (result.error.code === 'CONFLICT') onStale();
      return;
    }
    if (result.data.provider === 'STRIPE' && result.data.checkoutUrl) {
      setRedirecting(true);
      if (!redirectTo(result.data.checkoutUrl)) {
        setRedirecting(false);
        setError('The payment page address is invalid. Please try again later.');
      }
      return;
    }
    setCheckout(result.data);
  }

  async function payFake() {
    setError(null);
    const result = await payWithFakeProvider();
    if (result.error) {
      setError(result.error.message);
      if (result.error.code === 'CONFLICT') onStale();
      return;
    }
    void navigate(`/payment/success?booking=${booking.id}`, { replace: true });
  }

  return (
    <div className={styles.page}>
      <h1>Pay for your booking</h1>
      <div className={styles.card}>
        <BookingSummary
          serviceName={booking.service.name}
          staffName={booking.staff.fullName}
          start={booking.start}
          end={booking.end}
          price={booking.price}
          currency={booking.currency}
        />
        {heldUntil && (
          <p className={styles.muted}>We hold this time for you until {formatTime(heldUntil)}.</p>
        )}
        {error && <Alert tone="error">{error}</Alert>}

        {checkout ? (
          <section className={styles.fakeCheckout} aria-labelledby="fake-checkout-title">
            <h2 id="fake-checkout-title">Demo checkout</h2>
            <p className={styles.muted}>
              This backend runs without Stripe keys, so payments are simulated. No card is charged.
            </p>
            <div className={styles.actions}>
              <Button
                loading={paying}
                onClick={() => {
                  void payFake();
                }}
              >
                Pay {formatPrice(checkout.amount, checkout.currency)}
              </Button>
              <ButtonLink variant="secondary" to={`/payment/cancelled?booking=${booking.id}`}>
                Cancel payment
              </ButtonLink>
            </div>
          </section>
        ) : (
          <Button
            fullWidth
            loading={starting || redirecting}
            onClick={() => {
              void pay();
            }}
          >
            {redirecting
              ? 'Opening the payment page…'
              : `Pay ${formatPrice(booking.price, booking.currency)}`}
          </Button>
        )}
      </div>
    </div>
  );
}
