import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import {
  browserTimeZone,
  formatDay,
  formatTime,
  groupByDayPeriod,
  parseLocalDate,
  toLocalDate,
  upcomingDays,
} from '../../../lib/dates';
import { formatDuration, formatPrice } from '../../../lib/format';
import { useAuth } from '../../auth/authContext';
import { useServices } from '../../catalog/hooks/useServices';
import { BookingSummary } from '../components/BookingSummary';
import { ChoiceGroup } from '../components/ChoiceGroup';
import { useAvailability } from '../hooks/useAvailability';
import { useBookingCalendar } from '../hooks/useBookingCalendar';
import { useBookingStaff } from '../hooks/useBookingStaff';
import { useCreateBooking } from '../hooks/useCreateBooking';
import { ANY_STAFF, type Slot } from '../types';
import styles from './BookPage.module.css';

/** How many days ahead the date picker offers (booking-api allows up to 90). */
const DAYS_AHEAD = 14;

interface ParamsContext {
  /** Business "today", or null while the calendar loads. */
  today: string | null;
  /** Ids of staff who provide the chosen service, or null while they load. */
  staffIds: readonly string[] | null;
}

/**
 * Reads the wizard's choices from the URL, so a refresh or the sign-in round trip keeps them.
 * Values outside the offered choices (an old date, a staff member who does not provide the
 * service) fall back to the defaults instead of driving queries.
 */
function useBookingParams({ today, staffIds }: ParamsContext) {
  const [params, setParams] = useSearchParams();
  const days = useMemo(() => {
    const first = parseLocalDate(today);
    return first ? upcomingDays(first, DAYS_AHEAD) : [];
  }, [today]);
  const dayValues = days.map(toLocalDate);
  const requestedDate = params.get('date');
  const date = requestedDate && dayValues.includes(requestedDate) ? requestedDate : today;
  const requestedStaff = params.get('staff');
  const staffId =
    requestedStaff && (staffIds === null || staffIds.includes(requestedStaff))
      ? requestedStaff
      : ANY_STAFF;

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  return { serviceId: params.get('service'), staffId, date, days, update };
}

export function BookPage() {
  const [searchParams] = useSearchParams();
  const calendar = useBookingCalendar();
  const staff = useBookingStaff(searchParams.get('service'));
  const { serviceId, staffId, date, days, update } = useBookingParams({
    today: calendar.calendar?.today ?? null,
    staffIds: staff.loading || staff.error ? null : staff.staff.map((member) => member.id),
  });
  const services = useServices();
  // Wait for the specialists so an id from the URL is checked before it is queried.
  const availability = useAvailability({
    serviceId: staff.loading ? null : serviceId,
    staffId,
    date,
  });
  const service = services.services.find((item) => item.id === serviceId) ?? null;
  const slots = availability.availability?.slots ?? [];

  // The chosen slot belongs to one service/specialist/day and must still be free.
  const selectionKey = `${serviceId ?? ''}|${staffId}|${date ?? ''}`;
  const [selection, setSelection] = useState<{ key: string; slot: Slot } | null>(null);
  const slot =
    selection?.key === selectionKey &&
    slots.some(
      (item) => item.start === selection.slot.start && item.staff.id === selection.slot.staff.id,
    )
      ? selection.slot
      : null;
  const [notice, setNotice] = useState<string | null>(null);
  const summaryTitle = useRef<HTMLHeadingElement>(null);

  const changeChoice = (changes: Record<string, string | null>) => {
    setNotice(null);
    update(changes);
  };

  const zone = browserTimeZone();
  const businessZone = calendar.calendar?.timeZone;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Book an appointment</h1>
        <p>Choose a service, a specialist and a time. You pay online to confirm.</p>
      </header>

      <div className={styles.layout}>
        <div className={styles.steps}>
          <section className={styles.step} aria-label="Service">
            {services.loading && <LoadingState label="Loading services…" />}
            {services.error && (
              <ErrorState
                title="Could not load services"
                message={services.error.message}
                onRetry={services.retry}
              />
            )}
            {!services.loading && !services.error && (
              <ChoiceGroup
                legend="1. Service"
                name="service"
                layout="cards"
                value={serviceId}
                onChange={(value) => {
                  changeChoice({ service: value, staff: null });
                }}
                choices={services.services.map((item) => ({
                  value: item.id,
                  label: item.name,
                  hint: `${formatDuration(item.durationMinutes)} · ${formatPrice(item.price)}`,
                }))}
              />
            )}
          </section>

          {serviceId && (
            <section className={styles.step} aria-label="Specialist">
              {staff.loading ? (
                <LoadingState label="Loading specialists…" />
              ) : staff.error ? (
                <ErrorState
                  title="Could not load specialists"
                  message={staff.error.message}
                  onRetry={staff.retry}
                />
              ) : (
                <ChoiceGroup
                  legend="2. Specialist"
                  name="staff"
                  value={staffId}
                  onChange={(value) => {
                    changeChoice({ staff: value === ANY_STAFF ? null : value });
                  }}
                  choices={[
                    { value: ANY_STAFF, label: 'Any specialist' },
                    ...staff.staff.map((member) => ({ value: member.id, label: member.fullName })),
                  ]}
                />
              )}
            </section>
          )}

          {serviceId && (
            <section className={styles.step} aria-label="Date">
              {calendar.loading && <LoadingState label="Loading the calendar…" />}
              {calendar.error && (
                <ErrorState
                  title="Could not load the calendar"
                  message={calendar.error.message}
                  onRetry={calendar.retry}
                />
              )}
              {days.length > 0 && (
                <ChoiceGroup
                  legend="3. Date"
                  name="date"
                  value={date}
                  onChange={(value) => {
                    changeChoice({ date: value });
                  }}
                  choices={days.map((day) => ({ value: toLocalDate(day), label: formatDay(day) }))}
                />
              )}
              {businessZone && businessZone !== zone && (
                <p className={styles.note}>
                  Days follow the salon&apos;s calendar ({businessZone}); times are shown in your
                  time zone ({zone}).
                </p>
              )}
            </section>
          )}

          {serviceId && (
            <section className={styles.step} aria-label="Time" aria-busy={availability.loading}>
              {availability.loading && <LoadingState label="Looking for free times…" />}
              {availability.error?.code === 'BAD_USER_INPUT' && (
                <EmptyState title="No free times" message={availability.error.message} />
              )}
              {availability.error && availability.error.code !== 'BAD_USER_INPUT' && (
                <ErrorState
                  title="Could not load free times"
                  message={availability.error.message}
                  onRetry={availability.refresh}
                />
              )}
              {availability.availability?.slots.length === 0 && (
                <EmptyState
                  title="No free times on this day"
                  message="Try another day or another specialist."
                />
              )}
              {availability.availability && availability.availability.slots.length > 0 && (
                <div className={styles.periods}>
                  <h2 className={styles.stepTitle}>4. Time</h2>
                  {groupByDayPeriod(availability.availability.slots).map(({ period, items }) => (
                    <ChoiceGroup
                      key={period}
                      legend={period}
                      name="slot"
                      value={slot?.start ?? null}
                      onChange={(value) => {
                        const next = items.find((item) => item.start === value);
                        if (next) setSelection({ key: selectionKey, slot: next });
                        setNotice(null);
                      }}
                      choices={items.map((item) => ({
                        value: item.start,
                        label: formatTime(item.start),
                      }))}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <aside className={styles.aside} aria-label="Your booking">
          <h2 className={styles.stepTitle} ref={summaryTitle} tabIndex={-1}>
            Your booking
          </h2>
          {notice && <Alert tone="error">{notice}</Alert>}
          {service && slot ? (
            <ConfirmPanel
              serviceId={service.id}
              serviceName={service.name}
              price={service.price}
              slot={slot}
              onConflict={(message) => {
                setSelection(null);
                setNotice(message);
                availability.refresh();
                // The confirm button is gone; keep keyboard focus next to the explanation.
                summaryTitle.current?.focus();
              }}
            />
          ) : (
            <p className={styles.placeholder}>
              {serviceId ? 'Pick a free time to see the summary.' : 'Start by choosing a service.'}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

interface ConfirmPanelProps {
  serviceId: string;
  serviceName: string;
  price: string;
  slot: Slot;
  onConflict: (message: string) => void;
}

function ConfirmPanel({ serviceId, serviceName, price, slot, onConflict }: ConfirmPanelProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { createBooking, creating } = useCreateBooking();

  async function confirm() {
    const result = await createBooking({
      serviceId,
      staffId: slot.staff.id,
      startAt: slot.start,
    });
    if (result.booking) {
      void navigate(`/bookings/${result.booking.id}/pay`);
      return;
    }
    if (result.error.code === 'CONFLICT' || result.error.code === 'BAD_USER_INPUT') {
      onConflict(`${result.error.message} The list of free times has been refreshed.`);
      return;
    }
    toast.show({ tone: 'error', message: result.error.message });
  }

  return (
    <div className={styles.confirm}>
      <BookingSummary
        serviceName={serviceName}
        staffName={slot.staff.fullName}
        start={slot.start}
        end={slot.end}
        price={price}
      />
      {!user && (
        <div className={styles.actions}>
          <ButtonLink to="/login" state={{ from: `${location.pathname}${location.search}` }}>
            Sign in to book
          </ButtonLink>
          <p className={styles.placeholder}>
            New here?{' '}
            <Link to="/register" state={{ from: `${location.pathname}${location.search}` }}>
              Create an account
            </Link>
          </p>
        </div>
      )}
      {user && user.role !== 'CUSTOMER' && (
        <Alert tone="info">Bookings are made from customer accounts.</Alert>
      )}
      {user?.role === 'CUSTOMER' && (
        <Button
          fullWidth
          loading={creating}
          onClick={() => {
            void confirm();
          }}
        >
          Confirm and pay
        </Button>
      )}
    </div>
  );
}
