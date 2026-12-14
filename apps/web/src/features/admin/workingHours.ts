import type { DayOfWeek, WorkingHoursInput } from '../../gql/graphql';
import { DAYS_OF_WEEK, type WorkingHoursValues } from './schemas';
import type { WorkingHours } from './types';

export const DAY_NAMES: Record<DayOfWeek, { short: string; long: string }> = {
  MONDAY: { short: 'Mon', long: 'Monday' },
  TUESDAY: { short: 'Tue', long: 'Tuesday' },
  WEDNESDAY: { short: 'Wed', long: 'Wednesday' },
  THURSDAY: { short: 'Thu', long: 'Thursday' },
  FRIDAY: { short: 'Fri', long: 'Friday' },
  SATURDAY: { short: 'Sat', long: 'Saturday' },
  SUNDAY: { short: 'Sun', long: 'Sunday' },
};

/** Hours suggested when a day off is switched to a working day. */
export const DEFAULT_HOURS = { startTime: '09:00', endTime: '17:00' } as const;

/** The editor's seven rows, Monday first, from the saved schedule. */
export function toWorkingHoursForm(hours: readonly WorkingHours[]): WorkingHoursValues {
  return {
    days: DAYS_OF_WEEK.map((dayOfWeek) => {
      const saved = hours.find((entry) => entry.dayOfWeek === dayOfWeek);
      return saved
        ? { dayOfWeek, works: true, startTime: saved.startTime, endTime: saved.endTime }
        : { dayOfWeek, works: false, ...DEFAULT_HOURS };
    }),
  };
}

/** The schedule to save: one interval per working day; the other days become days off. */
export function fromWorkingHoursForm(values: WorkingHoursValues): WorkingHoursInput[] {
  return values.days
    .filter((day) => day.works)
    .map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime }));
}

export interface HoursFieldError {
  /** The form row (0 = Monday) and the input the message belongs to. */
  row: number;
  field: 'startTime' | 'endTime';
  message: string;
}

// booking-api names fields after the request body, e.g. "days[2].endTime" or "days[2]".
const DAYS_FIELD = /^days\[(\d+)\](?:\.(startTime|endTime))?$/;

/**
 * Maps backend validation errors onto the editor's rows. The backend's index counts only
 * the working days that were sent, so it is translated back to the seven-row form.
 * `unmatched` is true when some error has no row to show it on.
 */
export function mapHoursFieldErrors(
  fieldErrors: Readonly<Record<string, string>>,
  values: WorkingHoursValues,
): { errors: HoursFieldError[]; unmatched: boolean } {
  const sentRows = values.days.flatMap((day, row) => (day.works ? [row] : []));
  const errors: HoursFieldError[] = [];
  let unmatched = false;
  for (const [key, message] of Object.entries(fieldErrors)) {
    const match = DAYS_FIELD.exec(key);
    const row = match ? sentRows[Number(match[1])] : undefined;
    if (!match || row === undefined) {
      unmatched = true;
      continue;
    }
    // An error on the whole interval (start not before end) is shown under the end time.
    const field = match[2] === 'startTime' ? 'startTime' : 'endTime';
    errors.push({ row, field, message });
  }
  return { errors, unmatched };
}

/**
 * A short reading of the week: consecutive days with the same hours are joined, e.g.
 * ["Mon–Fri 09:00–17:00", "Sat 10:00–14:00"]. Empty when the person has no working hours.
 */
export function summarizeWeek(hours: readonly WorkingHours[]): string[] {
  const byDay = new Map(hours.map((entry) => [entry.dayOfWeek, entry]));
  const groups: { first: DayOfWeek; last: DayOfWeek; time: string }[] = [];
  let previous: DayOfWeek | null = null;
  for (const day of DAYS_OF_WEEK) {
    const entry = byDay.get(day);
    if (!entry) {
      previous = null;
      continue;
    }
    const time = `${entry.startTime}–${entry.endTime}`;
    const group = groups.at(-1);
    if (group && previous !== null && group.last === previous && group.time === time) {
      group.last = day;
    } else {
      groups.push({ first: day, last: day, time });
    }
    previous = day;
  }
  return groups.map(({ first, last, time }) => {
    const days =
      first === last
        ? DAY_NAMES[first].short
        : `${DAY_NAMES[first].short}–${DAY_NAMES[last].short}`;
    return `${days} ${time}`;
  });
}
