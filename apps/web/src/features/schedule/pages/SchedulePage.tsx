import { addDays, format } from 'date-fns';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../../components/Button';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import type { StaffScheduleQuery } from '../../../gql/graphql';
import {
  browserTimeZone,
  dayInZone,
  isSameTimeZone,
  parseLocalDate,
  timeInZone,
  toLocalDate,
  weekStart,
} from '../../../lib/dates';
import { StatusBadge } from '../../booking/components/StatusBadge';
import { useBookingCalendar } from '../../booking/hooks/useBookingCalendar';
import { useStaffSchedule } from '../hooks/useStaffSchedule';
import styles from './SchedulePage.module.css';

type ScheduleBooking = StaffScheduleQuery['myStaffSchedule'][number];

/** "14 – 20 Dec 2026", or "29 Dec 2026 – 4 Jan 2027" across years. */
function formatWeekRange(first: Date, last: Date): string {
  const sameYear = first.getFullYear() === last.getFullYear();
  const sameMonth = sameYear && first.getMonth() === last.getMonth();
  const start = format(first, sameMonth ? 'd' : sameYear ? 'd MMM' : 'd MMM yyyy');
  return `${start} – ${format(last, 'd MMM yyyy')}`;
}

/** The Monday of `date`'s week, or null when that week leaves four-digit years. */
function inRange(date: Date | null): Date | null {
  if (!date) return null;
  const monday = weekStart(date);
  const sunday = addDays(monday, 6);
  return monday.getFullYear() >= 1 && sunday.getFullYear() <= 9999 ? monday : null;
}

export function SchedulePage() {
  const calendar = useBookingCalendar();
  const [params, setParams] = useSearchParams();
  const today = calendar.calendar?.today ?? null;
  const zone = calendar.calendar?.timeZone ?? null;

  // The week shown: ?week=<any day of it>, or the business calendar's current week.
  const monday = useMemo(() => {
    const requested = inRange(parseLocalDate(params.get('week')));
    const fallback = parseLocalDate(today);
    return requested ?? (fallback ? weekStart(fallback) : null);
  }, [params, today]);
  const days = useMemo(
    () => (monday ? Array.from({ length: 7 }, (_, index) => addDays(monday, index)) : []),
    [monday],
  );
  const first = days[0];
  const last = days[6];
  const range = first && last ? { from: toLocalDate(first), to: toLocalDate(last) } : null;
  const { bookings, loading, error, refresh } = useStaffSchedule(range);

  const byDay = useMemo(() => {
    const groups = new Map<string, ScheduleBooking[]>();
    if (!zone) return groups;
    for (const booking of bookings) {
      const day = dayInZone(booking.start, zone);
      groups.set(day, [...(groups.get(day) ?? []), booking]);
    }
    return groups;
  }, [bookings, zone]);

  const goToWeek = (date: Date | null) => {
    const next = new URLSearchParams(params);
    if (date) next.set('week', toLocalDate(date));
    else next.delete('week');
    setParams(next, { replace: true });
  };

  if (calendar.loading) return <LoadingState label="Loading the calendar…" />;
  if (calendar.error || !first || !last || !zone) {
    return (
      <ErrorState
        title="Could not load the calendar"
        message={calendar.error?.message ?? 'Please try again.'}
        onRetry={calendar.retry}
      />
    );
  }

  const isCurrentWeek = range?.from === toLocalDate(weekStart(parseLocalDate(today) ?? first));
  const notLinked = error?.code === 'NOT_FOUND';

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>My schedule</h1>
          <p className={styles.range} aria-live="polite">
            Week of {formatWeekRange(first, last)}
          </p>
        </div>
        <nav className={styles.nav} aria-label="Week">
          <Button
            variant="secondary"
            onClick={() => {
              goToWeek(addDays(first, -7));
            }}
          >
            <span aria-hidden="true">←</span> Previous week
          </Button>
          <Button
            variant="secondary"
            disabled={isCurrentWeek}
            onClick={() => {
              goToWeek(null);
            }}
          >
            This week
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              goToWeek(addDays(first, 7));
            }}
          >
            Next week <span aria-hidden="true">→</span>
          </Button>
        </nav>
      </header>

      {!isSameTimeZone(zone, browserTimeZone()) && (
        <p className={styles.note}>Times are shown in the salon&apos;s time zone ({zone}).</p>
      )}

      {loading && <LoadingState label="Loading your schedule…" />}
      {notLinked && (
        <EmptyState
          title="No staff profile"
          message="Your account is not linked to a staff profile yet. Please contact the administrator."
        />
      )}
      {error && !notLinked && (
        <ErrorState
          title="Could not load your schedule"
          message={error.message}
          onRetry={refresh}
        />
      )}

      {!loading && !error && (
        <>
          <p className={styles.summary}>
            {bookings.length === 0
              ? 'No bookings this week.'
              : `${String(bookings.length)} ${bookings.length === 1 ? 'booking' : 'bookings'} this week.`}
          </p>
          <ol className={styles.week} aria-label="Days of the week">
            {days.map((day) => {
              const key = toLocalDate(day);
              const items = byDay.get(key) ?? [];
              const isToday = key === today;
              return (
                <li
                  key={key}
                  className={isToday ? `${styles.day} ${styles.today}` : styles.day}
                  aria-labelledby={`day-${key}`}
                >
                  <h2
                    id={`day-${key}`}
                    className={styles.dayTitle}
                    {...(isToday ? { 'aria-current': 'date' as const } : {})}
                  >
                    <span>{format(day, 'EEE')}</span> <span>{format(day, 'd MMM')}</span>
                    {isToday && (
                      <>
                        {' '}
                        <span className={styles.todayLabel}>Today</span>
                      </>
                    )}
                  </h2>
                  {items.length === 0 ? (
                    <p className={styles.free}>No bookings</p>
                  ) : (
                    <ul className={styles.bookings}>
                      {items.map((booking) => (
                        <li key={booking.id} className={styles.booking}>
                          <p className={styles.time}>
                            <time dateTime={booking.start}>{timeInZone(booking.start, zone)}</time>–
                            <time dateTime={booking.end}>{timeInZone(booking.end, zone)}</time>
                          </p>
                          <p className={styles.service}>{booking.service.name}</p>
                          <p className={styles.customer}>{booking.customer.fullName}</p>
                          <StatusBadge status={booking.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
