import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  createStaffSchema,
  updateStaffSchema,
  workingHoursSchema,
  type WorkingHoursValues,
} from './schemas';
import { toWorkingHoursForm } from './workingHours';

/** Field path → first message, for readable expectations. */
function issues(result: z.ZodSafeParseResult<unknown>): Record<string, string> {
  if (result.success) return {};
  const byPath: Record<string, string> = {};
  for (const issue of result.error.issues) {
    byPath[issue.path.join('.')] ??= issue.message;
  }
  return byPath;
}

describe('createStaffSchema', () => {
  const valid = {
    fullName: 'Ivy Chen',
    email: 'ivy@booking.local',
    password: 'Secret123',
    serviceIds: ['1'],
  };

  it('accepts a new staff member and trims name and email', () => {
    expect(
      createStaffSchema.parse({ ...valid, fullName: '  Ivy Chen ', email: ' ivy@booking.local ' }),
    ).toEqual(valid);
  });

  it('accepts no services', () => {
    expect(createStaffSchema.safeParse({ ...valid, serviceIds: [] }).success).toBe(true);
  });

  it.each([
    ['a blank name', { fullName: '   ' }, 'fullName', 'Enter a name'],
    ['a long name', { fullName: 'x'.repeat(101) }, 'fullName', 'Use at most 100 characters'],
    ['a bad email', { email: 'ivy@' }, 'email', 'Enter a valid email address'],
    ['an empty email', { email: '' }, 'email', 'Enter a valid email address'],
    [
      'a long email',
      {
        email: `${'a'.repeat(64)}@${['b', 'c', 'd'].map((c) => c.repeat(60)).join('.')}.eeeee.com`,
      },
      'email',
      'Use at most 254 characters',
    ],
    ['a short password', { password: '1234567' }, 'password', 'Use at least 8 characters'],
    ['a long password', { password: 'p'.repeat(73) }, 'password', 'Use at most 72 characters'],
  ])('rejects %s', (_case, override, field, message) => {
    expect(issues(createStaffSchema.safeParse({ ...valid, ...override }))[field]).toBe(message);
  });

  it('accepts passwords of exactly 8 and 72 characters', () => {
    expect(createStaffSchema.safeParse({ ...valid, password: 'p'.repeat(8) }).success).toBe(true);
    expect(createStaffSchema.safeParse({ ...valid, password: 'p'.repeat(72) }).success).toBe(true);
  });

  it('keeps spaces in a password', () => {
    expect(createStaffSchema.parse({ ...valid, password: ' secret 123 ' }).password).toBe(
      ' secret 123 ',
    );
  });
});

describe('updateStaffSchema', () => {
  it('accepts name, active flag and services, trimming the name', () => {
    expect(
      updateStaffSchema.parse({ fullName: ' Anna Novak ', active: false, serviceIds: [] }),
    ).toEqual({ fullName: 'Anna Novak', active: false, serviceIds: [] });
  });

  it('rejects a blank name', () => {
    expect(
      issues(updateStaffSchema.safeParse({ fullName: '', active: true, serviceIds: [] })),
    ).toEqual({ fullName: 'Enter a name' });
  });
});

describe('workingHoursSchema', () => {
  /** The form for a week where only Monday is worked, with Monday's row overridden. */
  function mondayOnly(startTime: string, endTime: string, works = true): WorkingHoursValues {
    const values = toWorkingHoursForm([]);
    values.days[0] = { dayOfWeek: 'MONDAY', works, startTime, endTime };
    return values;
  }

  it('accepts a week of days off', () => {
    expect(workingHoursSchema.safeParse(toWorkingHoursForm([])).success).toBe(true);
  });

  it.each([
    ['09:00', '17:00'],
    ['00:00', '23:59'],
    ['09:00', '09:01'],
  ])('accepts %s–%s', (start, end) => {
    expect(workingHoursSchema.safeParse(mondayOnly(start, end)).success).toBe(true);
  });

  it.each([
    ['ends when it starts', '09:00', '09:00'],
    ['ends before it starts', '17:00', '09:00'],
    ['runs past midnight', '22:00', '02:00'],
  ])('rejects a day that %s', (_case, start, end) => {
    expect(issues(workingHoursSchema.safeParse(mondayOnly(start, end)))).toEqual({
      'days.0.endTime': 'End after the start time',
    });
  });

  it.each([
    ['empty', ''],
    ['24:00', '24:00'],
    ['9:00 without a leading zero', '9:00'],
    ['with seconds', '09:00:00'],
    ['60 minutes', '09:60'],
  ])('rejects a time that is %s', (_case, time) => {
    expect(issues(workingHoursSchema.safeParse(mondayOnly(time, time)))).toEqual({
      'days.0.startTime': 'Enter a start time',
      'days.0.endTime': 'Enter an end time',
    });
  });

  it('reports the row of the invalid day', () => {
    const values = toWorkingHoursForm([]);
    values.days[4] = { dayOfWeek: 'FRIDAY', works: true, startTime: '18:00', endTime: '' };

    expect(issues(workingHoursSchema.safeParse(values))).toEqual({
      'days.4.endTime': 'Enter an end time',
    });
  });

  it('ignores the hours of days off', () => {
    expect(workingHoursSchema.safeParse(mondayOnly('', '', false)).success).toBe(true);
    expect(workingHoursSchema.safeParse(mondayOnly('17:00', '09:00', false)).success).toBe(true);
  });

  it('needs exactly seven rows', () => {
    const values = toWorkingHoursForm([]);

    expect(workingHoursSchema.safeParse({ days: values.days.slice(0, 6) }).success).toBe(false);
  });
});
