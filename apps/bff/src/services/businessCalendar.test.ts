import { describe, expect, it } from 'vitest';
import { createBusinessZoneCache, dayIn, probeDay } from './businessCalendar.js';

describe('business calendar helpers', () => {
  it('finds the calendar day of an instant in a zone', () => {
    const instant = new Date('2026-12-13T22:30:00Z');
    expect(dayIn('Europe/Chisinau', instant)).toBe('2026-12-14');
    expect(dayIn('America/New_York', instant)).toBe('2026-12-13');
    expect(dayIn('UTC', instant)).toBe('2026-12-13');
  });

  it('probes tomorrow in UTC, which no zone has passed yet', () => {
    expect(probeDay(new Date('2026-12-31T23:59:00Z'))).toBe('2027-01-01');
  });

  it('forgets the zone after the time to live', () => {
    let clock = 0;
    const cache = createBusinessZoneCache(1000, () => clock);
    expect(cache.get()).toBeNull();
    cache.set('Europe/Chisinau');
    clock = 999;
    expect(cache.get()).toBe('Europe/Chisinau');
    clock = 1000;
    expect(cache.get()).toBeNull();
  });
});
