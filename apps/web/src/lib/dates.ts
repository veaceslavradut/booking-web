import { addDays, format, isValid, parse, startOfDay, startOfWeek } from 'date-fns';

/** Date → "2026-12-14" in the browser's zone (the GraphQL LocalDate format). */
export function toLocalDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** "2026-12-14" → local midnight, or null if it is not a real date. */
export function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(date) ? date : null;
}

/** `count` consecutive days starting with the day of `from`. */
export function upcomingDays(from: Date, count: number): Date[] {
  const first = startOfDay(from);
  return Array.from({ length: count }, (_, index) => addDays(first, index));
}

/** "Mon 14 Dec" */
export function formatDay(date: Date): string {
  return format(date, 'EEE d MMM');
}

/** "Monday, 14 December 2026" */
export function formatLongDay(date: Date): string {
  return format(date, 'EEEE, d MMMM yyyy');
}

/** ISO date-time → "09:30" in the browser's zone. */
export function formatTime(iso: string): string {
  return format(new Date(iso), 'HH:mm');
}

/** ISO date-time → "Mon 14 Dec 2026, 09:30" in the browser's zone. */
export function formatDateTime(iso: string): string {
  return format(new Date(iso), 'EEE d MMM yyyy, HH:mm');
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Whether two IANA zone names mean the same zone (aliases such as UTC / Etc/UTC included). */
export function isSameTimeZone(a: string, b: string): boolean {
  const canonical = (zone: string) => {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
    } catch {
      return zone;
    }
  };
  return canonical(a) === canonical(b);
}

export type DayPeriod = 'Morning' | 'Afternoon' | 'Evening';

/** Groups items with an ISO `start` into morning (< 12:00), afternoon (< 17:00) and evening. */
export function groupByDayPeriod<T extends { start: string }>(
  items: readonly T[],
): { period: DayPeriod; items: T[] }[] {
  const groups: Record<DayPeriod, T[]> = { Morning: [], Afternoon: [], Evening: [] };
  for (const item of items) {
    const hour = new Date(item.start).getHours();
    groups[hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'].push(item);
  }
  return (Object.keys(groups) as DayPeriod[])
    .filter((period) => groups[period].length > 0)
    .map((period) => ({ period, items: groups[period] }));
}

/** Monday of the week that `date` falls in. */
export function weekStart(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: 1 });
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();

function partsInZone(iso: string, timeZone: string) {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    zoneFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return {
    day: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
  };
}

/** ISO date-time → its calendar day "YYYY-MM-DD" in `timeZone`. */
export function dayInZone(iso: string, timeZone: string): string {
  return partsInZone(iso, timeZone).day;
}

/** ISO date-time → "09:30" in `timeZone`. */
export function timeInZone(iso: string, timeZone: string): string {
  return partsInZone(iso, timeZone).time;
}
