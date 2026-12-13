import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatDay,
  formatLongDay,
  formatTime,
  isSameTimeZone,
  groupByDayPeriod,
  parseLocalDate,
  toLocalDate,
  dayInZone,
  timeInZone,
  upcomingDays,
  weekStart,
} from './dates';

// Tests run with TZ=UTC (vitest.config.ts).
describe('date helpers', () => {
  it('converts between dates and "YYYY-MM-DD"', () => {
    expect(toLocalDate(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-14');
    expect(parseLocalDate('2026-12-14')?.toISOString()).toBe('2026-12-14T00:00:00.000Z');
  });

  it.each([null, undefined, '', '2026-2-14', '2026-02-30', 'tomorrow'])(
    'rejects %j as a local date',
    (value) => {
      expect(parseLocalDate(value)).toBeNull();
    },
  );

  it('lists consecutive days from the start of today', () => {
    const days = upcomingDays(new Date('2026-12-31T15:00:00Z'), 3).map(toLocalDate);
    expect(days).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('formats days and times', () => {
    const date = new Date('2026-12-14T00:00:00Z');
    expect(formatDay(date)).toBe('Mon 14 Dec');
    expect(formatLongDay(date)).toBe('Monday, 14 December 2026');
    expect(formatTime('2026-12-14T11:00:00+02:00')).toBe('09:00');
    expect(formatDateTime('2026-12-14T09:05:00Z')).toBe('Mon 14 Dec 2026, 09:05');
  });

  it('finds weeks and zone-local days and times', () => {
    expect(toLocalDate(weekStart(new Date('2026-12-20T12:00:00Z')))).toBe('2026-12-14');
    expect(toLocalDate(weekStart(new Date('2026-12-14T00:00:00Z')))).toBe('2026-12-14');
    expect(dayInZone('2026-12-13T22:30:00Z', 'Europe/Chisinau')).toBe('2026-12-14');
    expect(timeInZone('2026-12-13T22:30:00Z', 'Europe/Chisinau')).toBe('00:30');
    expect(timeInZone('2026-12-13T22:30:00Z', 'America/New_York')).toBe('17:30');
  });

  it('groups slots into morning, afternoon and evening, skipping empty periods', () => {
    const slots = ['09:00', '11:45', '18:30'].map((time) => ({ start: `2026-12-14T${time}:00Z` }));

    expect(groupByDayPeriod(slots).map(({ period, items }) => [period, items.length])).toEqual([
      ['Morning', 2],
      ['Evening', 1],
    ]);
    expect(groupByDayPeriod([])).toEqual([]);
  });
});

describe('isSameTimeZone', () => {
  it('treats aliases as the same zone', () => {
    expect(isSameTimeZone('Europe/Kiev', 'Europe/Kyiv')).toBe(true);
    expect(isSameTimeZone('Europe/Chisinau', 'Europe/Chisinau')).toBe(true);
  });

  it('tells different zones apart, also unknown ones', () => {
    expect(isSameTimeZone('UTC', 'Europe/Chisinau')).toBe(false);
    expect(isSameTimeZone('Not/AZone', 'UTC')).toBe(false);
  });
});
