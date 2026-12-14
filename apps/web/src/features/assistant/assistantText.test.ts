import { describe, expect, it } from 'vitest';
import {
  describeInterpretation,
  describeTimeWindow,
  groupSuggestionsByDay,
  suggestionKey,
} from './assistantText';
import type { Interpretation, Suggestion } from './types';

const nothing: Interpretation = {
  service: null,
  staff: null,
  date: null,
  earliest: null,
  latest: null,
};

const suggestion = (start: string, end: string, staffId = '1'): Suggestion => ({
  serviceId: '1',
  staff: { id: staffId, fullName: staffId === '1' ? 'Anna Novak' : 'Mark Ellis' },
  start,
  end,
});

describe('describeTimeWindow', () => {
  it.each([
    ['18:00', '20:00', '18:00–20:00'],
    ['18:00', null, 'after 18:00'],
    [null, '12:00', 'until 12:00'],
    [null, null, null],
    [undefined, '', null],
  ])('%s / %s → %s', (earliest, latest, expected) => {
    expect(describeTimeWindow(earliest, latest)).toBe(expected);
  });
});

describe('describeInterpretation', () => {
  it('lists every understood part in a fixed order', () => {
    expect(
      describeInterpretation({
        service: { id: '1', name: 'Haircut' },
        staff: { id: '1', fullName: 'Anna Novak' },
        date: '2026-12-18',
        earliest: '18:00',
        latest: null,
      }),
    ).toEqual([
      { label: 'Service', value: 'Haircut' },
      { label: 'Specialist', value: 'Anna Novak' },
      { label: 'Day', value: 'Friday, 18 December 2026' },
      { label: 'Time', value: 'after 18:00' },
    ]);
  });

  it('is empty when nothing was understood', () => {
    expect(describeInterpretation(nothing)).toEqual([]);
  });

  it('skips a date that is not a real day', () => {
    expect(describeInterpretation({ ...nothing, date: '2026-02-30' })).toEqual([]);
  });
});

describe('groupSuggestionsByDay', () => {
  it('groups by day in order, sorting times within a day', () => {
    const groups = groupSuggestionsByDay([
      suggestion('2026-12-15T09:00:00Z', '2026-12-15T09:45:00Z'),
      suggestion('2026-12-14T18:00:00Z', '2026-12-14T18:45:00Z'),
      suggestion('2026-12-14T12:00:00Z', '2026-12-14T12:45:00Z', '2'),
    ]);

    expect(groups.map(({ day, label, items }) => [day, label, items.map((i) => i.start)])).toEqual([
      ['2026-12-14', 'Monday, 14 December 2026', ['2026-12-14T12:00:00Z', '2026-12-14T18:00:00Z']],
      ['2026-12-15', 'Tuesday, 15 December 2026', ['2026-12-15T09:00:00Z']],
    ]);
  });

  it('uses the browser calendar for times given with another offset', () => {
    // 01:30 at UTC+02:00 on the 15th is 23:30 UTC on the 14th in the (UTC) test browser.
    const [group] = groupSuggestionsByDay([
      suggestion('2026-12-15T01:30:00+02:00', '2026-12-15T02:15:00+02:00'),
    ]);
    expect(group?.day).toBe('2026-12-14');
    expect(group?.label).toBe('Monday, 14 December 2026');
  });

  it('is empty without suggestions', () => {
    expect(groupSuggestionsByDay([])).toEqual([]);
  });
});

describe('suggestionKey', () => {
  it('tells apart staff members free at the same time', () => {
    const start = '2026-12-14T12:00:00Z';
    expect(suggestionKey(suggestion(start, start, '1'))).not.toBe(
      suggestionKey(suggestion(start, start, '2')),
    );
  });
});
