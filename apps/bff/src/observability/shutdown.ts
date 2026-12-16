/**
 * Work to finish before the process exits (e.g. flushing traces). Shared through the module
 * cache by instrumentation.ts (loaded with --import) and main.ts.
 */
const hooks: (() => Promise<void>)[] = [];

export function onShutdown(hook: () => Promise<void>): void {
  hooks.push(hook);
}

/**
 * Runs all hooks; a failing hook never blocks the others or the exit, even one that throws
 * before returning its promise (hence the async wrapper).
 */
export async function runShutdownHooks(): Promise<void> {
  await Promise.allSettled(hooks.map(async (hook) => hook()));
}
