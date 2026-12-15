import type { AssistantAnswer } from '../features/assistant/types';
import { freeSlots, providersOf } from './availability';
import { dayOf, isLocalDay, shiftDay, timeOf, weekdayIndex, weekdayOf } from './calendar';
import type { DemoService, DemoStaff, DemoState } from './model';
import { BOOKING_HORIZON_DAYS } from './model';

// A TypeScript port of the core of booking-api's RuleBasedIntentParser and AssistantService,
// so the demo answers the same requests the real backend does without an AI key.

const MAX_SUGGESTIONS = 10;
const SEARCH_DAYS = 14;
const LAST_AMBIGUOUS_HOUR = 7;

const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b`;
const AFTER = new RegExp(String.raw`\b(?:after|from|since|not before)\s+${TIME}`, 'g');
const BEFORE = new RegExp(String.raw`\b(?:before|until|till|by|not after)\s+${TIME}`, 'g');
const AT = new RegExp(String.raw`\bat\s+${TIME}`, 'g');
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export interface Intent {
  service: DemoService | null;
  staff: DemoStaff | null;
  date: string | null;
  earliest: string | null;
  latest: string | null;
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whole words only: "trim" does not match "trimmer". */
function containsWord(input: string, phrase: string): boolean {
  const needle = phrase.trim().toLowerCase();
  return (
    needle.length > 0 &&
    new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(needle)}(?![\p{L}\p{N}])`, 'u').test(input)
  );
}

/** The first real time a pattern finds: "after 99, maybe after 5pm" gives 17:00. */
function findTime(pattern: RegExp, input: string): string | null {
  for (const match of input.matchAll(pattern)) {
    let hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const suffix = match[3];
    if (suffix === 'pm' && hour < 12) hour += 12;
    else if (suffix === 'am' && hour === 12) hour = 0;
    // Nobody books a haircut at 6 in the morning.
    else if (!suffix && hour >= 1 && hour <= LAST_AMBIGUOUS_HOUR) hour += 12;
    if (hour <= 23 && minute <= 59) {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
  }
  return null;
}

/** "Friday" is the next Friday, today included; "next Friday" skips today. */
function findWeekday(input: string, today: string): string | null {
  const current = weekdayIndex(weekdayOf(today));
  for (const [index, name] of WEEKDAYS.entries()) {
    if (containsWord(input, name) || containsWord(input, name.slice(0, 3))) {
      const ahead = (index - current + 7) % 7;
      return shiftDay(today, ahead === 0 && input.includes(`next ${name}`) ? 7 : ahead);
    }
  }
  return null;
}

function findDate(input: string, today: string): string | null {
  if (input.includes('day after tomorrow')) return shiftDay(today, 2);
  if (input.includes('tomorrow')) return shiftDay(today, 1);
  if (input.includes('today') || input.includes('tonight')) return today;
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(input)?.[1];
  if (iso) return isLocalDay(iso) ? iso : null;
  return findWeekday(input, today);
}

/** The longest name that occurs in the text, so "Kids haircut" wins over "Haircut". */
function longestMatch<T>(input: string, items: readonly T[], name: (item: T) => string): T | null {
  return (
    items
      .filter((item) => containsWord(input, name(item)))
      .sort((a, b) => name(b).length - name(a).length)[0] ?? null
  );
}

/** Reads a request such as "Haircut on Friday after 6pm with Anna". */
export function parseIntent(text: string, state: DemoState, today: string): Intent {
  const input = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  let earliest = findTime(AFTER, input) ?? findTime(AT, input);
  let latest = findTime(BEFORE, input);
  const words = input.replace('good morning', ' ').replace('good evening', ' ');
  if (!earliest && !latest) {
    if (containsWord(words, 'morning')) latest = '12:00';
    else if (containsWord(words, 'afternoon')) {
      earliest = '12:00';
      latest = '17:00';
    } else if (containsWord(words, 'evening') || containsWord(words, 'tonight')) {
      earliest = '17:00';
    }
  }
  const services = state.services.filter((service) => service.active);
  const staff = state.staff.filter((member) => member.active);
  return {
    service: longestMatch(input, services, (service) => service.name),
    staff:
      longestMatch(input, staff, (member) => member.fullName) ??
      staff.find((member) => containsWord(input, member.fullName.split(' ')[0] ?? '')) ??
      null,
    date: findDate(input, today),
    earliest,
    latest,
  };
}

function suggestionsFor(state: DemoState, intent: Intent & { service: DemoService }, now: Date) {
  const today = dayOf(now);
  const days = intent.date
    ? [intent.date]
    : Array.from({ length: SEARCH_DAYS }, (_, index) => shiftDay(today, index));
  const candidates = intent.staff ? [intent.staff] : providersOf(state, intent.service.id);
  const found: AssistantAnswer['suggestions'] = [];
  for (const day of days) {
    const slots = candidates
      .flatMap((member) =>
        freeSlots(state, { service: intent.service, staffId: member.id, day, now }),
      )
      .filter(
        (slot) =>
          (!intent.earliest || timeOf(slot.start) >= intent.earliest) &&
          (!intent.latest || timeOf(slot.end) <= intent.latest),
      )
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    for (const slot of slots.slice(0, MAX_SUGGESTIONS - found.length)) {
      found.push({
        serviceId: intent.service.id,
        staff: { id: slot.staff.id, fullName: slot.staff.fullName },
        start: slot.start.toISOString(),
        end: slot.end.toISOString(),
      });
    }
    if (found.length >= MAX_SUGGESTIONS) break;
  }
  return found;
}

/** booking-api's answer to an assistant request, from the rule-based parser. */
export function answerRequest(state: DemoState, message: string, now: Date): AssistantAnswer {
  const today = dayOf(now);
  const intent = parseIntent(message, state, today);
  const answer = (reply: string, suggestions: AssistantAnswer['suggestions'] = []) => ({
    interpretedBy: 'RULES' as const,
    interpretation: {
      service: intent.service && { id: intent.service.id, name: intent.service.name },
      staff: intent.staff && { id: intent.staff.id, fullName: intent.staff.fullName },
      date: intent.date,
      earliest: intent.earliest,
      latest: intent.latest,
    },
    message: reply,
    suggestions,
  });
  const names = (items: readonly { name?: string; fullName?: string }[]) =>
    items.map((item) => item.name ?? item.fullName ?? '').join(', ');

  const { service } = intent;
  if (!service) {
    return answer(
      `Which service would you like? We offer: ${names(state.services.filter((item) => item.active))}`,
    );
  }
  if (intent.staff && !intent.staff.serviceIds.includes(service.id)) {
    return answer(
      `${intent.staff.fullName} does not provide ${service.name}. It is provided by: ${names(
        providersOf(state, service.id),
      )}`,
    );
  }
  const last = shiftDay(today, BOOKING_HORIZON_DAYS);
  if (intent.date && (intent.date < today || intent.date > last)) {
    return answer(`We can book from ${today} to ${last}.`);
  }
  const suggestions = suggestionsFor(state, { ...intent, service }, now);
  return answer(
    suggestions.length > 0
      ? 'Here are the first free slots that match your request.'
      : 'No free slots match your request. Try another day or time.',
    suggestions,
  );
}
