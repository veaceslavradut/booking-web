import { Link } from 'react-router';
import { formatTime } from '../../../lib/dates';
import { describeInterpretation, groupSuggestionsByDay, suggestionKey } from '../assistantText';
import type { AssistantAnswer as Answer, Suggestion } from '../types';
import styles from './AssistantAnswer.module.css';

interface AssistantAnswerProps {
  answer: Answer;
  /** Key of the suggestion being booked, if any. */
  booking: string | null;
  onBook: (suggestion: Suggestion) => void;
  /** Set when the salon's zone differs from the browser's: the understood day and time are in it. */
  salonTimeZone?: string | undefined;
  /** id of the reply text, so the results heading can point to it. */
  messageId: string;
}

/** How the request was understood and the free times that match it, one click to book. */
export function AssistantAnswer({
  answer,
  booking,
  onBook,
  salonTimeZone,
  messageId,
}: AssistantAnswerProps) {
  const understood = describeInterpretation(answer.interpretation);
  const days = groupSuggestionsByDay(answer.suggestions);
  const serviceName = answer.interpretation.service?.name ?? 'Appointment';

  return (
    <div className={styles.answer}>
      <p id={messageId} className={styles.message}>
        {answer.message}
      </p>

      {understood.length > 0 && (
        <div className={styles.understood}>
          <h3 className={styles.subheading}>
            Understood{' '}
            <span className={styles.by}>
              {answer.interpretedBy === 'AI' ? 'by AI' : 'by keyword matching'}
              {salonTimeZone ? `, in salon time (${salonTimeZone})` : ''}
            </span>
          </h3>
          <dl className={styles.facts}>
            {understood.map((row) => (
              <div key={row.label} className={styles.fact}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {days.length > 0 ? (
        days.map((group) => (
          <section key={group.day} className={styles.day} aria-labelledby={`day-${group.day}`}>
            <h3 id={`day-${group.day}`} className={styles.subheading}>
              {group.label}
            </h3>
            <ul className={styles.slots}>
              {group.items.map((suggestion) => {
                const key = suggestionKey(suggestion);
                const time = `${formatTime(suggestion.start)}–${formatTime(suggestion.end)}`;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={styles.slot}
                      // Starts with the visible text (WCAG 2.5.3), then adds the context.
                      aria-label={`${time}, ${suggestion.staff.fullName}, book ${serviceName} on ${group.label}`}
                      aria-busy={booking === key || undefined}
                      disabled={booking !== null}
                      onClick={() => {
                        onBook(suggestion);
                      }}
                    >
                      <span className={styles.time}>{time}</span>
                      <span className={styles.staff}>{suggestion.staff.fullName}</span>
                      <span className={styles.cta}>{booking === key ? 'Booking…' : 'Book'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      ) : (
        <p className={styles.fallback}>
          Prefer to pick step by step? <Link to="/book">Choose a service, specialist and time</Link>
          .
        </p>
      )}
    </div>
  );
}
