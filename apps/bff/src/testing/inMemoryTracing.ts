import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { context, trace } from '@opentelemetry/api';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';

/**
 * Registers a real tracer provider with an in-memory exporter and an AsyncLocalStorage context
 * manager as the OpenTelemetry globals. Call once per test file (beforeAll): tracers obtained
 * at module load keep the provider they first resolved, so re-registering per test would not
 * reach them. `exporter.reset()` between tests; `stop()` in afterAll.
 */
export function startInMemoryTracing() {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
  const contextManager = new AsyncLocalStorageContextManager().enable();
  context.setGlobalContextManager(contextManager);
  trace.setGlobalTracerProvider(provider);
  return {
    exporter,
    async stop() {
      await provider.shutdown();
      trace.disable();
      context.disable();
    },
  };
}
