import { HttpResponse } from 'msw';
import { AskAssistantMutation } from '../features/assistant/api';
import type { AssistantAnswer } from '../features/assistant/types';
import { api, graphqlError, mockCalendar, services, slotsFor, staffMembers } from './handlers';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Every request the mock assistant received. Reset after every test. */
export const mockAssistant: { requests: { message: string; timeZone: string | null }[] } = {
  requests: [],
};

export function resetMockAssistant() {
  mockAssistant.requests = [];
}

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "tomorrow" or a weekday name → the next such business day; otherwise no day. */
function requestedDay(text: string, today: string): string | null {
  if (text.includes('tomorrow')) return addDays(today, 1);
  if (text.includes('today')) return today;
  const weekday = WEEKDAYS.findIndex((name) => text.includes(name));
  if (weekday < 0) return null;
  const current = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (weekday - current + 7) % 7 || 7);
}

/** "after 6pm" / "morning" / "evening" → a time window. */
function requestedWindow(text: string): { earliest: string | null; latest: string | null } {
  const after = /after (\d{1,2})\s*(am|pm)?/.exec(text);
  if (after) {
    const hour = Number(after[1]) + (after[2] === 'pm' && Number(after[1]) < 12 ? 12 : 0);
    return { earliest: `${String(hour).padStart(2, '0')}:00`, latest: null };
  }
  if (text.includes('morning')) return { earliest: null, latest: '12:00' };
  if (text.includes('evening')) return { earliest: '17:00', latest: null };
  return { earliest: null, latest: null };
}

/**
 * A keyword-matching stand-in for booking-api's rule-based parser, over the mock catalog.
 * Times are UTC, like `slotsFor`.
 */
export function answerRequest(message: string, today: string): AssistantAnswer {
  const text = message.toLowerCase();
  const service = services.find((item) => text.includes(item.name.toLowerCase())) ?? null;
  const staff =
    staffMembers.find((member) => {
      const firstName = member.fullName.split(' ')[0]?.toLowerCase() ?? '';
      return firstName.length > 0 && text.includes(firstName);
    }) ?? null;
  const date = requestedDay(text, today);
  const window = requestedWindow(text);
  const answer = (reply: string, suggestions: AssistantAnswer['suggestions'] = []) => ({
    interpretedBy: 'RULES' as const,
    interpretation: {
      service: service && { id: service.id, name: service.name },
      staff: staff && { id: staff.id, fullName: staff.fullName },
      date,
      ...window,
    },
    message: reply,
    suggestions,
  });

  if (!service) {
    return answer(
      `Which service would you like? We offer: ${services.map((item) => item.name).join(', ')}`,
    );
  }
  if (staff && !staff.services.some((item) => item.id === service.id)) {
    return answer(`${staff.fullName} does not provide ${service.name}.`);
  }
  const providers = staffMembers.filter((member) =>
    member.services.some((item) => item.id === service.id),
  );
  const days = date ? [date] : [today, addDays(today, 1), addDays(today, 2)];
  const suggestions = days
    .flatMap((day) => slotsFor(day, staff?.id ?? null))
    .filter((slot) => providers.some((member) => member.id === slot.staff.id))
    .filter((slot) => {
      const start = slot.start.slice(11, 16);
      const end = slot.end.slice(11, 16);
      return (
        (!window.earliest || start >= window.earliest) && (!window.latest || end <= window.latest)
      );
    })
    .slice(0, 10)
    .map((slot) => ({
      serviceId: service.id,
      staff: slot.staff,
      start: slot.start,
      end: slot.end,
    }));
  return answer(
    suggestions.length > 0
      ? 'Here are the first free slots that match your request.'
      : 'No free slots match your request. Try another day or time.',
    suggestions,
  );
}

export const assistantHandlers = [
  api.mutation(AskAssistantMutation, ({ variables: { message, timeZone } }) => {
    mockAssistant.requests.push({ message, timeZone: timeZone ?? null });
    if (message.trim().length === 0) {
      return graphqlError('BAD_USER_INPUT', 'Invalid request', { message: 'must not be blank' });
    }
    const today = mockCalendar.today ?? new Date().toISOString().slice(0, 10);
    return HttpResponse.json({ data: { askAssistant: answerRequest(message, today) } });
  }),
];
