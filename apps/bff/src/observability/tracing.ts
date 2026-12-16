import { context, propagation, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { onShutdown } from './shutdown.js';

/** Paths polled by probes and scrapers: tracing them is noise. */
const UNTRACED_PATHS = new Set(['/health', '/metrics']);

/**
 * OpenTelemetry tracing with an OTLP/HTTP exporter, which reads the standard
 * OTEL_EXPORTER_OTLP_* variables (endpoint, headers, timeout). Only the trace SDK is used
 * (not @opentelemetry/sdk-node, which also pulls in gRPC/proto exporters and a logs pipeline).
 * Spans:
 * - incoming HTTP requests (http), continuing the caller's W3C traceparent if any;
 * - GraphQL executions (the useGraphqlTracing Yoga plugin, as Yoga does not run graphql-js's
 *   execute, which @opentelemetry/instrumentation-graphql would patch);
 * - outgoing booking-api calls (fetch, via undici), which also send traceparent so a
 *   tracing-enabled booking-api continues the same trace.
 */
export function startTracing(): void {
  const provider = new TracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME ?? 'booking-bff',
    }),
    spanLimits: { attributeValueLengthLimit: 1024 },
    spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);
  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) =>
          UNTRACED_PATHS.has((request.url ?? '').split('?')[0] ?? ''),
      }),
      new UndiciInstrumentation(),
    ],
  });
  onShutdown(() => provider.shutdown());
}
