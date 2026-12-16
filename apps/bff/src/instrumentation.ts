/*
 * Preloaded before the app (`node --import ./dist/instrumentation.js dist/main.js`), so
 * OpenTelemetry can patch http and graphql before they are imported.
 *
 * Tracing is optional: it starts only when an OTLP endpoint is configured
 * (OTEL_EXPORTER_OTLP_ENDPOINT or OTEL_EXPORTER_OTLP_TRACES_ENDPOINT) and OTEL_SDK_DISABLED is
 * not "true". Otherwise this file loads nothing else and costs nothing.
 */
import { existsSync } from 'node:fs';
import * as nodeModule from 'node:module';

if (existsSync('.env')) process.loadEnvFile('.env');

// An empty value (e.g. copied from .env.example) counts as unset.
const endpoint = [
  process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
].find((value) => value !== undefined && value !== '');

/** Only these ESM imports need patching; fetch (undici) is traced through diagnostics_channel. */
const PATCHED_MODULES = ['http', 'https'];

if (endpoint && process.env.OTEL_SDK_DISABLED !== 'true') {
  try {
    // ESM imports (node:http from our ESM code) can only be patched through a loader hook.
    // In-thread hooks (module.registerHooks) where Node.js supports them; otherwise the older
    // off-thread loader, the only option on Node.js 22 before 22.22.3.
    const { register, supportsSyncHooks } = await import('import-in-the-middle/register-hooks.mjs');
    if (supportsSyncHooks()) {
      register({ include: PATCHED_MODULES });
    } else {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- fallback for older Node.js 22
      nodeModule.register('import-in-the-middle/hook.mjs', import.meta.url, {
        data: { include: PATCHED_MODULES },
      });
    }
    const { startTracing } = await import('./observability/tracing.js');
    startTracing();
  } catch (error) {
    // Tracing is optional: a bad configuration must not keep the BFF from starting.
    console.error('OpenTelemetry tracing could not start; continuing without it.', error);
  }
}
