import type { ExecutionResult } from 'graphql';
import type { Plugin } from 'graphql-yoga';
import type { Middleware } from 'openapi-fetch';
import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';
import { describeOperation } from './operation.js';

/*
 * Prometheus metrics. Every label value is bounded by our own code or schema (operation type,
 * root field, booking-api path template, HTTP status, error code), never by what a client
 * sends, so a client cannot grow the number of time series.
 */

const LATENCY_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

export interface Metrics {
  registry: Registry;
  graphqlOperations: Histogram<'operation_type' | 'root_field' | 'outcome'>;
  graphqlErrors: Counter<'code'>;
  backendRequests: Histogram<'method' | 'route' | 'status'>;
}

export interface MetricsOptions {
  /** Node.js process metrics (CPU, memory, event loop lag, GC). Off in tests. */
  defaultMetrics?: boolean;
}

export function createMetrics({ defaultMetrics = true }: MetricsOptions = {}): Metrics {
  const registry = new Registry();
  registry.setDefaultLabels({ service: 'booking-bff' });
  if (defaultMetrics) collectDefaultMetrics({ register: registry });

  return {
    registry,
    graphqlOperations: new Histogram({
      name: 'bff_graphql_operation_duration_seconds',
      help: 'Execution time of GraphQL operations, by type, first root field and outcome.',
      labelNames: ['operation_type', 'root_field', 'outcome'],
      buckets: LATENCY_BUCKETS,
      registers: [registry],
    }),
    graphqlErrors: new Counter({
      name: 'bff_graphql_errors_total',
      help: 'GraphQL errors returned to clients, by extensions.code.',
      labelNames: ['code'],
      registers: [registry],
    }),
    backendRequests: new Histogram({
      name: 'bff_backend_request_duration_seconds',
      help: 'booking-api REST calls until response headers, by method, path template and status ("error" when no response).',
      labelNames: ['method', 'route', 'status'],
      buckets: LATENCY_BUCKETS,
      registers: [registry],
    }),
  };
}

/**
 * The code clients receive. Errors without one are Yoga's own request errors (e.g. a missing
 * query string, HTTP 400): BAD_REQUEST rather than inflating INTERNAL_SERVER_ERROR, which the
 * BFF's error masking sets explicitly for real failures.
 */
function errorCode(error: { extensions?: Record<string, unknown> | undefined }): string {
  const code = error.extensions?.code;
  if (typeof code === 'string') return code;
  const http = error.extensions?.http;
  const status =
    typeof http === 'object' && http !== null && 'status' in http ? http.status : undefined;
  return typeof status === 'number' && status >= 400 && status < 500 ? 'BAD_REQUEST' : 'UNKNOWN';
}

/**
 * Yoga plugin. Times each execution (outcome: any error or none) and counts errors by the code
 * the client actually receives: counted when the response is produced, after the BFF's error
 * masking turned backend failures into codes, and including parse and validation failures.
 */
export function useMetrics(metrics: Metrics): Plugin {
  return {
    onExecute({ args, executeFn, setExecuteFn }) {
      const { operationType, rootField } = describeOperation(args);
      const timer = metrics.graphqlOperations.startTimer({
        operation_type: operationType,
        root_field: rootField,
      });
      let stopped = false;
      const stop = (outcome: 'success' | 'error') => {
        if (stopped) return;
        stopped = true;
        timer({ outcome });
      };
      // onExecuteDone only runs when execution resolves; record rejections too.
      setExecuteFn((executeArgs): Promise<unknown> =>
        Promise.resolve()
          .then((): unknown => executeFn(executeArgs))
          .catch((error: unknown) => {
            stop('error');
            throw error;
          }),
      );
      return {
        onExecuteDone({ result }) {
          // Incremental delivery (@defer/@stream) is not enabled; only plain results arrive here.
          const errors = Symbol.asyncIterator in result ? [] : (result as ExecutionResult).errors;
          stop(errors?.length ? 'error' : 'success');
        },
      };
    },
    onResultProcess({ result }) {
      if (Symbol.asyncIterator in result) return;
      for (const single of Array.isArray(result) ? result : [result]) {
        for (const error of single.errors ?? []) {
          metrics.graphqlErrors.inc({ code: errorCode(error) });
        }
      }
    },
  };
}

/** Serves the registry in the Prometheus text format on GET /metrics. */
export function useMetricsEndpoint(metrics: Metrics, path = '/metrics'): Plugin {
  return {
    async onRequest(payload) {
      const { request, url, fetchAPI } = payload;
      if (url.pathname !== path) return;
      if (request.method !== 'GET') {
        payload.endResponse(
          new fetchAPI.Response(null, { status: 405, headers: { allow: 'GET' } }),
        );
        return;
      }
      payload.endResponse(
        new fetchAPI.Response(await metrics.registry.metrics(), {
          headers: { 'content-type': metrics.registry.contentType },
        }),
      );
    },
  };
}

/**
 * openapi-fetch middleware: times every booking-api call by its OpenAPI path template, until
 * the response headers arrive. Keep it the only (or last) middleware: openapi-fetch skips
 * onResponse/onError when another middleware answers or throws first, and the timer would leak.
 */
export function backendMetricsMiddleware(metrics: Metrics): Middleware {
  // Timers of in-flight requests, by openapi-fetch's per-request id.
  const inFlight = new Map<string, (labels: { status: string }) => void>();
  const finish = (id: string, status: string) => {
    inFlight.get(id)?.({ status });
    inFlight.delete(id);
  };

  return {
    onRequest({ id, request, schemaPath }) {
      inFlight.set(
        id,
        metrics.backendRequests.startTimer({ method: request.method, route: schemaPath }),
      );
      return undefined;
    },
    onResponse({ id, response }) {
      finish(id, String(response.status));
      return undefined;
    },
    onError({ id }) {
      finish(id, 'error');
      return undefined;
    },
  };
}
