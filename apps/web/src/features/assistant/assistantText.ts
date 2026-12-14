import { formatLongDay, parseLocalDate, toLocalDate } from '../../lib/dates';
import type { Interpretation, Suggestion } from './types';

/** Requests offered as one-click examples. */
export const EXAMPLE_REQUESTS = [
  'Haircut on Friday after 6pm with Anna',
  'Beard trim tomorrow morning',
  'Hair coloring next week',
] as const;

/** "after 18:00", "until 20:00", "18:00–20:00", or null when no time was given. */
export function describeTimeWindow(
  earliest: string | null | undefined,
  latest: string | null | undefined,
): string | null {
  if (earliest && latest) return `${earliest}–${latest}`;
  if (earliest) return `after ${earliest}`;
  if (latest) return `until ${latest}`;
  return null;
}

/** The parts of the request the assistant understood, as label/value rows. */
export function describeInterpretation(
  interpretation: Interpretation,
): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (interpretation.service) rows.push({ label: 'Service', value: interpretation.service.name });
  if (interpretation.staff) {
    rows.push({ label: 'Specialist', value: interpretation.staff.fullName });
  }
  const day = parseLocalDate(interpretation.date);
  if (day) rows.push({ label: 'Day', value: formatLongDay(day) });
  const time = describeTimeWindow(interpretation.earliest, interpretation.latest);
  if (time) rows.push({ label: 'Time', value: time });
  return rows;
}

/** Suggestions per day of the browser's calendar, earliest first. */
export function groupSuggestionsByDay(
  suggestions: readonly Suggestion[],
): { day: string; label: string; items: Suggestion[] }[] {
  const sorted = [...suggestions].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const groups = new Map<string, Suggestion[]>();
  for (const suggestion of sorted) {
    const day = toLocalDate(new Date(suggestion.start));
    const items = groups.get(day);
    if (items) items.push(suggestion);
    else groups.set(day, [suggestion]);
  }
  return [...groups.entries()].map(([day, items]) => ({
    day,
    label: formatLongDay(new Date(items[0]?.start ?? day)),
    items,
  }));
}

/** Identifies a suggestion: one staff member can only start one booking at a time. */
export function suggestionKey(suggestion: Suggestion): string {
  return `${suggestion.staff.id}@${suggestion.start}`;
}
