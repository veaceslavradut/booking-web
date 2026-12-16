import { describe, expect, it, vi } from 'vitest';
import { isChunkLoadError, reloadForNewVersion } from './chunkErrors';

const KEY = 'booking-web:chunk-reload-at';
const T0 = Date.UTC(2026, 11, 16, 9, 0, 0);

/** An in-memory stand-in for sessionStorage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('isChunkLoadError', () => {
  it.each([
    [
      'Chrome',
      'Failed to fetch dynamically imported module: https://demo.test/assets/BookPage-abc123.js',
    ],
    ['Safari', 'Importing a module script failed.'],
    [
      'Firefox',
      'error loading dynamically imported module: https://demo.test/assets/BookPage-abc123.js',
    ],
  ])('recognises the %s dynamic import failure', (_browser, message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });

  it('ignores the same message on an error that is not a TypeError', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /a.js'))).toBe(
      false,
    );
  });

  it('ignores unrelated TypeErrors', () => {
    expect(
      isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'id')")),
    ).toBe(false);
    expect(isChunkLoadError(new TypeError('Failed to fetch'))).toBe(false);
  });

  it('ignores values that are not errors', () => {
    expect(isChunkLoadError('Importing a module script failed.')).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
    expect(isChunkLoadError({ message: 'Importing a module script failed.' })).toBe(false);
  });
});

describe('reloadForNewVersion', () => {
  it('reloads on the first failure and remembers when', () => {
    const storage = memoryStorage();
    const reload = vi.fn();

    expect(reloadForNewVersion(storage, reload, T0)).toBe(true);

    expect(reload).toHaveBeenCalledOnce();
    expect(storage.values.get(KEY)).toBe(String(T0));
  });

  it('does not reload again within 10 seconds of the last reload', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    reloadForNewVersion(storage, reload, T0);
    reload.mockClear();

    expect(reloadForNewVersion(storage, reload, T0 + 9_999)).toBe(false);

    expect(reload).not.toHaveBeenCalled();
    expect(storage.values.get(KEY)).toBe(String(T0));
  });

  it('reloads again once 10 seconds have passed', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    reloadForNewVersion(storage, reload, T0);
    reload.mockClear();

    expect(reloadForNewVersion(storage, reload, T0 + 10_000)).toBe(true);

    expect(reload).toHaveBeenCalledOnce();
    expect(storage.values.get(KEY)).toBe(String(T0 + 10_000));
  });

  it('honours a reload time stored by an earlier page load', () => {
    const storage = memoryStorage({ [KEY]: String(T0) });
    const reload = vi.fn();

    expect(reloadForNewVersion(storage, reload, T0 + 2_000)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when storage cannot be read', () => {
    const reload = vi.fn();
    const storage = {
      getItem: () => {
        throw new DOMException('Access denied', 'SecurityError');
      },
      setItem: vi.fn(),
    };

    expect(reloadForNewVersion(storage, reload, T0)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when storage cannot be written', () => {
    const reload = vi.fn();
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };

    expect(reloadForNewVersion(storage, reload, T0)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
