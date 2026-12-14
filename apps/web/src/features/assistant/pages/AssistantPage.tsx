import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert } from '../../../components/Alert';
import { useToast } from '../../../components/toast/toastContext';
import { browserTimeZone, isSameTimeZone } from '../../../lib/dates';
import { useBookingCalendar } from '../../booking/hooks/useBookingCalendar';
import { useCreateBooking } from '../../booking/hooks/useCreateBooking';
import { suggestionKey } from '../assistantText';
import { AssistantAnswer } from '../components/AssistantAnswer';
import { AssistantForm } from '../components/AssistantForm';
import { useAskAssistant } from '../hooks/useAskAssistant';
import type { AssistantAnswer as Answer, Suggestion } from '../types';
import styles from './AssistantPage.module.css';

/** Free-text booking: "Haircut on Friday after 6pm with Anna" → matching free times. */
export function AssistantPage() {
  const { ask } = useAskAssistant();
  const { createBooking } = useCreateBooking();
  const calendar = useBookingCalendar();
  const navigate = useNavigate();
  const toast = useToast();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  const [focusResults, setFocusResults] = useState(0);
  const latestRequest = useRef(0);

  // After a new answer, or after a taken time was dropped, focus moves to the results heading,
  // which also reads out the reply (aria-describedby).
  useEffect(() => {
    if (focusResults > 0) resultsHeading.current?.focus();
  }, [focusResults]);

  async function askAssistant(message: string) {
    const request = ++latestRequest.current;
    const result = await ask(message);
    // Only the latest request may change the page.
    if (request !== latestRequest.current) return null;
    setNotice(null);
    if (result.error) {
      // Suggestions for an earlier request would look like the answer to this one.
      setAnswer(null);
      return result.error;
    }
    setAnswer(result.answer);
    setFocusResults((count) => count + 1);
    return null;
  }

  async function book(suggestion: Suggestion) {
    const key = suggestionKey(suggestion);
    setBooking(key);
    setNotice(null);
    const result = await createBooking({
      serviceId: suggestion.serviceId,
      staffId: suggestion.staff.id,
      startAt: suggestion.start,
    });
    setBooking(null);
    if (result.booking) {
      void navigate(`/bookings/${result.booking.id}/pay`);
      return;
    }
    if (result.error.code === 'CONFLICT' || result.error.code === 'BAD_USER_INPUT') {
      // That time is gone: drop it and keep the other suggestions.
      setAnswer((current) =>
        current
          ? {
              ...current,
              suggestions: current.suggestions.filter((item) => suggestionKey(item) !== key),
            }
          : current,
      );
      setNotice(`${result.error.message} Pick another time or ask again.`);
      setFocusResults((count) => count + 1);
      return;
    }
    toast.show({ tone: 'error', message: result.error.message });
  }

  const zone = browserTimeZone();
  // Unknown while the calendar loads or if it fails: the zone notes are simply left out.
  const businessZone = calendar.calendar?.timeZone;
  const salonZone = businessZone && !isSameTimeZone(businessZone, zone) ? businessZone : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Smart assistant</h1>
        <p>Describe the appointment you want and we will find matching free times.</p>
      </header>

      <section className={styles.panel} aria-label="Your request">
        <AssistantForm onAsk={askAssistant} disabled={booking !== null} />
        {salonZone && (
          <p className={styles.note}>
            Days and times you mention are read in the salon&apos;s time zone ({salonZone});
            suggestions are shown in yours ({zone}).
          </p>
        )}
      </section>

      {answer && (
        <section className={styles.panel} aria-labelledby="assistant-results">
          <h2
            id="assistant-results"
            ref={resultsHeading}
            tabIndex={-1}
            aria-describedby="assistant-reply"
          >
            Suggestions
          </h2>
          {notice && <Alert tone="error">{notice}</Alert>}
          <AssistantAnswer
            answer={answer}
            booking={booking}
            salonTimeZone={salonZone}
            messageId="assistant-reply"
            onBook={(suggestion) => {
              void book(suggestion);
            }}
          />
        </section>
      )}
    </div>
  );
}
