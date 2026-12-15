import { DEMO_STORAGE_KEY } from './accounts';
import { dayOf, shiftDay } from './calendar';
import type { DemoState } from './model';
import { createDemoState } from './seed';

/** Where the demo backend reads and writes its data. */
export interface DemoStore {
  read: () => DemoState;
  write: (state: DemoState) => void;
}

/** Data older than this is replaced, so the calendar never drifts far into the past. */
const MAX_AGE_DAYS = 7;

function isDemoState(value: unknown): value is DemoState {
  if (typeof value !== 'object' || value === null) return false;
  const state = value as Partial<Record<keyof DemoState, unknown>>;
  return (
    state.version === 1 &&
    typeof state.seededOn === 'string' &&
    typeof state.nextId === 'number' &&
    [state.users, state.services, state.staff, state.bookings].every(Array.isArray)
  );
}

function parse(json: string | null): DemoState | null {
  if (json === null) return null;
  try {
    const value: unknown = JSON.parse(json);
    return isDemoState(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the demo's data in Web Storage, so bookings survive reloads and are shared between tabs.
 * Missing, unreadable or stale data is replaced by a fresh seed.
 */
export function createStorageStore(
  storage: Storage,
  now: () => Date = () => new Date(),
): DemoStore {
  // Used when storage is full or disabled: changes then last until the page is reloaded.
  let fallback: string | null = null;

  function load(): DemoState | null {
    try {
      return parse(storage.getItem(DEMO_STORAGE_KEY)) ?? parse(fallback);
    } catch {
      return parse(fallback);
    }
  }

  function write(state: DemoState) {
    fallback = JSON.stringify(state);
    try {
      storage.setItem(DEMO_STORAGE_KEY, fallback);
    } catch {
      // Keep the in-memory copy.
    }
  }

  return {
    read() {
      const stored = load();
      if (stored && stored.seededOn >= shiftDay(dayOf(now()), -MAX_AGE_DAYS)) return stored;
      const fresh = createDemoState(now());
      write(fresh);
      return fresh;
    },
    write,
  };
}

/** Keeps the data in memory; reads return copies, like a real backend would. */
export function createMemoryStore(initial: DemoState): DemoStore {
  let current = structuredClone(initial);
  return {
    read: () => structuredClone(current),
    write(state) {
      current = structuredClone(state);
    },
  };
}
