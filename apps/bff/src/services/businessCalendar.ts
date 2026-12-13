/** booking-api reports its business time zone with every availability response; remember it. */
export interface BusinessZoneCache {
  get(): string | null;
  set(zone: string): void;
}

export function createBusinessZoneCache(
  ttlMs = 60 * 60 * 1000,
  now: () => number = Date.now,
): BusinessZoneCache {
  let entry: { zone: string; storedAt: number } | null = null;
  return {
    get() {
      return entry && now() - entry.storedAt < ttlMs ? entry.zone : null;
    },
    set(zone) {
      entry = { zone, storedAt: now() };
    },
  };
}

/** The calendar day ("YYYY-MM-DD") that `instant` falls on in `timeZone`. */
export function dayIn(timeZone: string, instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * A day that is inside booking-api's booking window whatever the business zone: zones are at
 * most 14 hours from UTC, so tomorrow in UTC is never before the business "today".
 */
export function probeDay(instant: Date): string {
  return new Date(instant.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
