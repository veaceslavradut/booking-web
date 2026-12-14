import { describe, expect, it } from 'vitest';
import type { DayOfWeek } from '../../gql/graphql';
import type { WorkingHoursValues } from './schemas';
import type { WorkingHours } from './types';
import {
  DEFAULT_HOURS,
  fromWorkingHoursForm,
  mapHoursFieldErrors,
  summarizeWeek,
  toWorkingHoursForm,
} from './workingHours';

const hours = (dayOfWeek: DayOfWeek, startTime: string, endTime: string): WorkingHours => ({
  dayOfWeek,
  startTime,
  endTime,
});

const WEEKDAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const nineToFive = WEEKDAYS.map((day) => hours(day, '09:00', '17:00'));

describe('toWorkingHoursForm', () => {
  it('gives seven rows, Monday first, with days off for an empty schedule', () => {
    const form = toWorkingHoursForm([]);

    expect(form.days.map((day) => day.dayOfWeek)).toEqual([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ]);
    expect(form.days.every((day) => !day.works)).toBe(true);
    // Days off still carry suggested hours, used when the day is switched on.
    expect(form.days[0]).toEqual({ dayOfWeek: 'MONDAY', works: false, ...DEFAULT_HOURS });
  });

  it('marks saved days as worked with their hours, whatever order they come in', () => {
    const form = toWorkingHoursForm([
      hours('SUNDAY', '11:00', '15:00'),
      hours('TUESDAY', '08:30', '12:45'),
    ]);

    expect(form.days[1]).toEqual({
      dayOfWeek: 'TUESDAY',
      works: true,
      startTime: '08:30',
      endTime: '12:45',
    });
    expect(form.days[6]).toEqual({
      dayOfWeek: 'SUNDAY',
      works: true,
      startTime: '11:00',
      endTime: '15:00',
    });
    expect(form.days.filter((day) => day.works)).toHaveLength(2);
    expect(form.days[0]).toEqual({ dayOfWeek: 'MONDAY', works: false, ...DEFAULT_HOURS });
  });
});

describe('fromWorkingHoursForm', () => {
  it('sends only worked days, without the form-only flag', () => {
    const values: WorkingHoursValues = toWorkingHoursForm([hours('MONDAY', '09:00', '17:00')]);

    expect(fromWorkingHoursForm(values)).toEqual([
      { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '17:00' },
    ]);
  });

  it('sends an empty schedule when every day is off', () => {
    expect(fromWorkingHoursForm(toWorkingHoursForm([]))).toEqual([]);
  });

  it('drops the hours of a day switched off, even if they were edited', () => {
    const values = toWorkingHoursForm([
      hours('MONDAY', '09:00', '17:00'),
      hours('TUESDAY', '09:00', '17:00'),
    ]);
    const tuesday = values.days[1];
    if (!tuesday) throw new Error('Tuesday row missing');
    values.days[1] = { ...tuesday, works: false, startTime: '06:00', endTime: '07:00' };

    expect(fromWorkingHoursForm(values)).toEqual([
      { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '17:00' },
    ]);
  });

  it('round-trips a saved schedule in week order', () => {
    const saved = [hours('SATURDAY', '10:00', '14:00'), ...nineToFive];

    expect(fromWorkingHoursForm(toWorkingHoursForm(saved))).toEqual([
      ...nineToFive,
      hours('SATURDAY', '10:00', '14:00'),
    ]);
  });
});

describe('summarizeWeek', () => {
  it('is empty without working hours', () => {
    expect(summarizeWeek([])).toEqual([]);
  });

  it('shows a single day by its short name', () => {
    expect(summarizeWeek([hours('WEDNESDAY', '10:00', '18:00')])).toEqual(['Wed 10:00–18:00']);
  });

  it('joins consecutive days with the same hours', () => {
    expect(summarizeWeek([...nineToFive, hours('SATURDAY', '10:00', '14:00')])).toEqual([
      'Mon–Fri 09:00–17:00',
      'Sat 10:00–14:00',
    ]);
  });

  it('joins two adjacent days as a range', () => {
    expect(
      summarizeWeek([hours('SATURDAY', '10:00', '14:00'), hours('SUNDAY', '10:00', '14:00')]),
    ).toEqual(['Sat–Sun 10:00–14:00']);
  });

  it('does not join days with the same hours across a day off', () => {
    expect(
      summarizeWeek([hours('MONDAY', '09:00', '17:00'), hours('WEDNESDAY', '09:00', '17:00')]),
    ).toEqual(['Mon 09:00–17:00', 'Wed 09:00–17:00']);
  });

  it('splits a run where the hours change and does not rejoin later', () => {
    expect(
      summarizeWeek([
        hours('MONDAY', '09:00', '17:00'),
        hours('TUESDAY', '09:00', '17:00'),
        hours('WEDNESDAY', '12:00', '20:00'),
        hours('THURSDAY', '09:00', '17:00'),
      ]),
    ).toEqual(['Mon–Tue 09:00–17:00', 'Wed 12:00–20:00', 'Thu 09:00–17:00']);
  });

  it('treats different end times as different hours', () => {
    expect(
      summarizeWeek([hours('MONDAY', '09:00', '17:00'), hours('TUESDAY', '09:00', '17:30')]),
    ).toEqual(['Mon 09:00–17:00', 'Tue 09:00–17:30']);
  });

  it('does not wrap Sunday around to Monday', () => {
    expect(
      summarizeWeek([hours('SUNDAY', '10:00', '14:00'), hours('MONDAY', '10:00', '14:00')]),
    ).toEqual(['Mon 10:00–14:00', 'Sun 10:00–14:00']);
  });

  it('orders the summary Monday first, whatever the input order', () => {
    expect(summarizeWeek([...nineToFive].reverse())).toEqual(['Mon–Fri 09:00–17:00']);
  });

  it('covers a full week with the same hours as one range', () => {
    const everyDay = [
      ...nineToFive,
      hours('SATURDAY', '09:00', '17:00'),
      hours('SUNDAY', '09:00', '17:00'),
    ];

    expect(summarizeWeek(everyDay)).toEqual(['Mon–Sun 09:00–17:00']);
  });
});

describe('mapHoursFieldErrors', () => {
  // Rows: Monday off, Tuesday–Saturday worked, Sunday off.
  const values = toWorkingHoursForm([
    hours('TUESDAY', '09:00', '17:00'),
    hours('WEDNESDAY', '09:00', '17:00'),
    hours('THURSDAY', '09:00', '17:00'),
    hours('FRIDAY', '09:00', '17:00'),
    hours('SATURDAY', '10:00', '14:00'),
  ]);

  it('translates the index of the sent days back to the seven form rows', () => {
    expect(
      mapHoursFieldErrors(
        { 'days[0].startTime': 'bad start', 'days[4].endTime': 'bad end' },
        values,
      ),
    ).toEqual({
      errors: [
        { row: 1, field: 'startTime', message: 'bad start' },
        { row: 5, field: 'endTime', message: 'bad end' },
      ],
      unmatched: false,
    });
  });

  it('shows an error on the whole interval under the end time', () => {
    expect(mapHoursFieldErrors({ 'days[2]': 'start must be before end' }, values)).toEqual({
      errors: [{ row: 3, field: 'endTime', message: 'start must be before end' }],
      unmatched: false,
    });
  });

  it('flags errors that have no row: other fields and indexes past the sent days', () => {
    expect(
      mapHoursFieldErrors(
        { days: 'too many days', 'days[5].endTime': 'out of range', staffId: 'unknown' },
        values,
      ),
    ).toEqual({ errors: [], unmatched: true });
  });

  it('reports a mix of matched and unmatched errors', () => {
    const result = mapHoursFieldErrors(
      { 'days[1].endTime': 'bad end', 'days[0].dayOfWeek': 'duplicate day' },
      values,
    );
    expect(result.errors).toEqual([{ row: 2, field: 'endTime', message: 'bad end' }]);
    expect(result.unmatched).toBe(true);
  });

  it('returns nothing for an error without field errors', () => {
    expect(mapHoursFieldErrors({}, values)).toEqual({ errors: [], unmatched: false });
  });
});
