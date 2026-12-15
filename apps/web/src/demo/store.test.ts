import { describe, expect, it } from 'vitest';
import { DEMO_STORAGE_KEY } from './accounts';
import type { DemoState } from './model';
import { createDemoState } from './seed';
import { createMemoryStore, createStorageStore } from './store';

const NOW = new Date('2026-12-15T08:00:00Z');
const clock = () => NOW;

/** A Web Storage stand-in; `failWrites` makes it behave like a full or disabled storage. */
class FakeStorage implements Storage {
  private readonly items = new Map<string, string>();
  constructor(private readonly failWrites = false) {}
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    this.items.set(key, value);
  }
}

function stored(storage: Storage): DemoState | null {
  const json = storage.getItem(DEMO_STORAGE_KEY);
  return json === null ? null : (JSON.parse(json) as DemoState);
}

/** Seeded data, marked so a test can tell it apart from a fresh seed. */
function savedState(seededOn: string): DemoState {
  return { ...createDemoState(new Date(`${seededOn}T08:00:00Z`)), sessionUserId: '4' };
}

describe('createStorageStore', () => {
  it('seeds and saves fresh data when the storage is empty', () => {
    const storage = new FakeStorage();
    const state = createStorageStore(storage, clock).read();

    expect(state).toEqual(createDemoState(NOW));
    expect(stored(storage)).toEqual(state);
  });

  it.each([
    ['unreadable JSON', '{not json'],
    ['another shape', JSON.stringify({ version: 2, seededOn: '2026-12-15' })],
    ['null', 'null'],
    ...(['services', 'staff', 'nextId'] as const).map((field) => {
      const rest = Object.entries({ ...createDemoState(NOW), sessionUserId: '4' }).filter(
        ([key]) => key !== field,
      );
      return [`data without ${field}`, JSON.stringify(Object.fromEntries(rest))];
    }),
  ])('replaces %s with a fresh seed', (_, json) => {
    const storage = new FakeStorage();
    storage.setItem(DEMO_STORAGE_KEY, json);

    const state = createStorageStore(storage, clock).read();

    expect(state).toEqual(createDemoState(NOW));
    expect(stored(storage)).toEqual(state);
  });

  it('returns the saved data while it is at most a week old', () => {
    const storage = new FakeStorage();
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(savedState('2026-12-08')));

    const state = createStorageStore(storage, clock).read();

    expect(state.seededOn).toBe('2026-12-08');
    expect(state.sessionUserId).toBe('4');
  });

  it('replaces data older than a week, so the calendar does not drift into the past', () => {
    const storage = new FakeStorage();
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(savedState('2026-12-07')));

    const state = createStorageStore(storage, clock).read();

    expect(state.seededOn).toBe('2026-12-15');
    expect(state.sessionUserId).toBeNull();
    expect(stored(storage)?.seededOn).toBe('2026-12-15');
  });

  it('saves what is written, for the next read and for other tabs', () => {
    const storage = new FakeStorage();
    const store = createStorageStore(storage, clock);
    const state = store.read();
    state.sessionUserId = '1';

    store.write(state);

    expect(store.read().sessionUserId).toBe('1');
    expect(createStorageStore(storage, clock).read().sessionUserId).toBe('1');
  });

  it('keeps changes in memory when the storage refuses writes', () => {
    const store = createStorageStore(new FakeStorage(true), clock);
    const state = store.read();
    expect(state.seededOn).toBe('2026-12-15');

    state.sessionUserId = '4';
    store.write(state);

    expect(store.read().sessionUserId).toBe('4');
  });

  it('keeps working when the storage cannot even be read', () => {
    const storage = new FakeStorage(true);
    storage.getItem = () => {
      throw new DOMException('Access denied', 'SecurityError');
    };
    const store = createStorageStore(storage, clock);

    const state = store.read();
    state.sessionUserId = '4';
    store.write(state);

    expect(store.read().sessionUserId).toBe('4');
  });
});

describe('createMemoryStore', () => {
  it('hands out copies, so only written changes stick', () => {
    const initial = createDemoState(NOW);
    const store = createMemoryStore(initial);

    const first = store.read();
    first.sessionUserId = '4';
    expect(store.read().sessionUserId).toBeNull();

    store.write(first);
    first.sessionUserId = '1';
    expect(store.read().sessionUserId).toBe('4');

    initial.services.length = 0;
    expect(store.read().services.length).toBeGreaterThan(0);
  });
});
