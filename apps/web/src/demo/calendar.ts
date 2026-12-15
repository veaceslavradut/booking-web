import { addDays, format, parse } from 'date-fns';
import type { DayOfWeek } from '../gql/graphql';

// The demo salon works in the browser's time zone, so plain Date arithmetic is enough.

const DAYS: readonly DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

function midnight(day: string): Date {
  return parse(day, 'yyyy-MM-dd', new Date());
}

/** Date → its local day, "2026-12-14". */
export function dayOf(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** "2026-12-14", 2 → "2026-12-16". */
export function shiftDay(day: string, days: number): string {
  return dayOf(addDays(midnight(day), days));
}

/** "2026-12-14", "09:30" → that local wall-clock time. */
export function atTime(day: string, time: string): Date {
  return parse(`${day} ${time}`, 'yyyy-MM-dd HH:mm', new Date());
}

/** Date → local "HH:mm". */
export function timeOf(date: Date): string {
  return format(date, 'HH:mm');
}

export function weekdayOf(day: string): DayOfWeek {
  return DAYS[midnight(day).getDay()] ?? 'MONDAY';
}

/** 0 for Sunday … 6 for Saturday. */
export function weekdayIndex(day: DayOfWeek): number {
  return DAYS.indexOf(day);
}

export function isLocalDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(midnight(value).getTime());
}
