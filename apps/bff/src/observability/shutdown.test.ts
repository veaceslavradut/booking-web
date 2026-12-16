import { describe, expect, it, vi } from 'vitest';

// The hooks live in a module-level array: load a fresh module per test.
async function loadShutdown() {
  vi.resetModules();
  return import('./shutdown.js');
}

describe('shutdown hooks', () => {
  it('runs every registered hook', async () => {
    const { onShutdown, runShutdownHooks } = await loadShutdown();
    const first = vi.fn(() => Promise.resolve());
    const second = vi.fn(() => Promise.resolve());
    onShutdown(first);
    onShutdown(second);

    await runShutdownHooks();

    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('still runs the other hooks and resolves when one hook rejects', async () => {
    const { onShutdown, runShutdownHooks } = await loadShutdown();
    const failing = vi.fn(() => Promise.reject(new Error('exporter unreachable')));
    const other = vi.fn(() => Promise.resolve());
    onShutdown(failing);
    onShutdown(other);

    await expect(runShutdownHooks()).resolves.toBeUndefined();

    expect(failing).toHaveBeenCalledOnce();
    expect(other).toHaveBeenCalledOnce();
  });

  it('waits for slow hooks before resolving', async () => {
    const { onShutdown, runShutdownHooks } = await loadShutdown();
    let flushed = false;
    onShutdown(async () => {
      await new Promise((resolve) => setImmediate(resolve));
      flushed = true;
    });

    await runShutdownHooks();

    expect(flushed).toBe(true);
  });

  it('resolves when nothing was registered', async () => {
    const { runShutdownHooks } = await loadShutdown();

    await expect(runShutdownHooks()).resolves.toBeUndefined();
  });
});

describe('shutdown hooks with a synchronously throwing hook', () => {
  // KNOWN BUG: runShutdownHooks calls `hooks.map((hook) => hook())`, so a hook that throws
  // before returning a promise aborts the map: later hooks never run and the call rejects.
  // Fix: `Promise.allSettled(hooks.map(async (hook) => hook()))`. Remove `.fails` then.
  it('still runs the other hooks', async () => {
    const { onShutdown, runShutdownHooks } = await loadShutdown();
    const other = vi.fn(() => Promise.resolve());
    onShutdown(() => {
      throw new Error('not async');
    });
    onShutdown(other);

    await expect(runShutdownHooks()).resolves.toBeUndefined();

    expect(other).toHaveBeenCalledOnce();
  });
});
