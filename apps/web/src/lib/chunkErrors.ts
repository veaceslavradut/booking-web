/*
 * After a redeploy, a tab opened on the previous version asks for page chunks that no longer
 * exist (hashed names). The fix is to load the new index.html: reload once, and never loop.
 */

const RELOAD_KEY = 'booking-web:chunk-reload-at';
/** A second failure within this window is not a stale tab; show the error instead. */
const RELOAD_WINDOW_MS = 10_000;

/** Browsers word a failed dynamic import differently; all of them throw a TypeError. */
export function isChunkLoadError(error: unknown): boolean {
  return (
    error instanceof TypeError &&
    /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
      error.message,
    )
  );
}

/**
 * Reloads the page unless it already did so in the last few seconds.
 * Returns whether a reload was started.
 */
export function reloadForNewVersion(
  storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage,
  reload: () => void = () => {
    window.location.reload();
  },
  now: number = Date.now(),
): boolean {
  let last = 0;
  try {
    last = Number(storage.getItem(RELOAD_KEY) ?? 0);
    if (now - last < RELOAD_WINDOW_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    // Storage unavailable (privacy mode): without the loop guard, do not reload automatically.
    return false;
  }
  reload();
  return true;
}
