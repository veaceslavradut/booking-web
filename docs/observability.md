# Observability

The GraphQL BFF (`apps/bff`) exposes **Prometheus metrics** and can send **OpenTelemetry
traces**. Both are basic and cheap; nothing in the SPA changes.

| Signal  | Default                                      | Where                                              |
| ------- | -------------------------------------------- | -------------------------------------------------- |
| Metrics | On outside production (`METRICS_ENABLED`)    | `GET /metrics` on the BFF port (4000), text format |
| Traces  | Off until an OTLP endpoint is configured     | OTLP/HTTP to any collector (Jaeger, Tempo, ...)    |
| Logs    | pino JSON; `trace_id`/`span_id` when tracing | stdout (`docker compose logs bff`)                 |

Code: `apps/bff/src/observability/` and `apps/bff/src/instrumentation.ts`.

## Metrics

`GET /metrics` returns the Prometheus text format. Other methods get `405` (`Allow: GET`).
`METRICS_ENABLED` defaults to `true` outside production and to `false` when
`NODE_ENV=production`, because the endpoint has no authentication. `compose.yaml` sets it to
`true`: there the BFF port is not published. Set `METRICS_ENABLED=false` to turn the endpoint
and the recording off.

Every series carries the label `service="booking-bff"`.

| Metric                                   | Type      | Labels                                    | What                                                                                                                         |
| ---------------------------------------- | --------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `nodejs_*`, `process_*`                  | various   | —                                         | Node.js default metrics: CPU, memory, event loop lag, GC, handles.                                                           |
| `bff_graphql_operation_duration_seconds` | histogram | `operation_type`, `root_field`, `outcome` | Execution time of each GraphQL operation. `outcome` is `success` or `error` (any error in the result).                       |
| `bff_graphql_errors_total`               | counter   | `code`                                    | Errors returned to clients, by the `extensions.code` they receive (see below).                                               |
| `bff_backend_request_duration_seconds`   | histogram | `method`, `route`, `status`               | booking-api REST calls. `route` is the OpenAPI path template (`/api/services/{id}`); `status` is the HTTP status or `error`. |

Notes:

- `operation_type` is `query`, `mutation`, `subscription` or `unknown`; `root_field` is the
  first root field of the operation (`services`, `login`, ...).
- `bff_graphql_errors_total` is counted when the response is produced, after the BFF's error
  masking. So it shows the codes from [bff.md](bff.md#error-codes) (`UNAUTHENTICATED`,
  `BACKEND_UNAVAILABLE`, ...) plus requests rejected before execution:
  `GRAPHQL_VALIDATION_FAILED` for invalid queries and `BAD_REQUEST` for parse errors. An error
  without `extensions.code` is counted as `BAD_REQUEST` when it carries a 4xx HTTP status and
  as `UNKNOWN` otherwise.
- `status="error"` means booking-api gave no response (unreachable, timeout).
- Latency buckets: 5 ms to 10 s.

Useful queries:

```promql
# p95 latency per GraphQL root field
histogram_quantile(0.95, sum by (le, root_field) (rate(bff_graphql_operation_duration_seconds_bucket[5m])))

# booking-api error rate (5xx or no response)
sum(rate(bff_backend_request_duration_seconds_count{status=~"5..|error"}[5m]))

# errors by code
sum by (code) (rate(bff_graphql_errors_total[5m]))
```

### Scrape config (example)

No Prometheus server is included in this repository. A minimal scrape job for a Prometheus
container on the same Compose network:

```yaml
scrape_configs:
  - job_name: booking-bff
    metrics_path: /metrics
    static_configs:
      - targets: ['bff:4000']
```

## Tracing

### Enable

Tracing is **off** unless both are true:

- `OTEL_EXPORTER_OTLP_ENDPOINT` (or `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`) is set and not empty;
- `OTEL_SDK_DISABLED` is not `true`.

Then `instrumentation.ts`, preloaded with `node --import` (the `dev` and `start` scripts and the
Docker `CMD`), registers an ESM loader hook (import-in-the-middle) and starts a
`TracerProvider` (`@opentelemetry/sdk-trace`) with a batch span processor and an OTLP/HTTP
exporter, plus the `http` and `undici` instrumentations. When tracing is off, it loads nothing
else. If tracing fails to start, the error is logged and the BFF runs without it.

| Variable                                                   | Default       | Notes                                                 |
| ---------------------------------------------------------- | ------------- | ----------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                              | (empty = off) | Collector base URL, e.g. `http://jaeger:4318`.        |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`                       | (empty)       | Full traces URL; overrides the base URL for traces.   |
| `OTEL_SERVICE_NAME`                                        | `booking-bff` | Service name shown in the trace viewer.               |
| `OTEL_SDK_DISABLED`                                        | (empty)       | `true` turns tracing off even with an endpoint set.   |
| `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_EXPORTER_OTLP_TIMEOUT` | SDK defaults  | Standard OTLP exporter settings, e.g. an auth header. |

### What is traced

```text
POST /graphql                      incoming HTTP (server span)
└── mutation createBooking         one span per GraphQL execution
    ├── booking-api call           outgoing fetch (client span)
    └── booking-api call           outgoing fetch (client span)
```

- **Incoming HTTP requests**, named `POST /graphql`. `/health` and `/metrics` are not traced
  (probe and scraper noise).
- **One span per GraphQL execution**, named `<type> <root field>` (`query services`,
  `mutation login`). Attributes: `graphql.operation.type`, `graphql.root_field`,
  `graphql.operation.name` when the client sent one (cut to 100 characters). On errors the
  span gets `ERROR` status, `graphql.error.count` and up to 5 `graphql.error` events with
  `error.type`, `graphql.error.path` and, for booking-api failures, `booking_api.status` and
  `booking_api.error_kind`. Error **messages are not recorded**: GraphQL errors can quote
  variable values (a password in a coercion error). Only unexpected exceptions (bugs) are
  recorded in full, with message and stack.
- **Outgoing booking-api calls** (`fetch`, via the undici instrumentation), as children of the
  GraphQL span.

### Propagation

W3C Trace Context: an incoming `traceparent` header is continued, and `traceparent` is sent to
booking-api, so a tracing-enabled booking-api joins the same trace.

### Log correlation

pino log lines written inside a span get `trace_id` and `span_id` fields, so a log line can be
looked up in the trace viewer. Without tracing nothing is added.

### Shutdown

On `SIGTERM`/`SIGINT` the BFF stops accepting connections, then flushes pending spans for at
most 3 s (so an unreachable collector cannot hold up the exit) and exits. A forced exit after
10 s covers everything else.

### Design notes

- **Bounded label values (cardinality).** Metric labels come only from the schema and the code:
  operation type, first root field, OpenAPI path template, HTTP status, error code. The
  client-chosen operation name is never a label (it is only a span attribute), and backend
  routes use the template, not the real path with ids. A client cannot create new time series.
- **A Yoga plugin instead of `@opentelemetry/instrumentation-graphql`.** GraphQL Yoga executes
  operations through `@graphql-tools/executor`, not graphql-js `execute`, so that
  instrumentation only saw parse and validate. The `useGraphqlTracing` plugin wraps the actual
  execution, and runs it inside the span so booking-api calls nest under it.
- **ESM loader hook.** The BFF is ESM, so modules can only be patched through a loader hook. It
  uses `module.registerHooks` (in-thread) where Node.js supports it and falls back to
  `module.register` on Node.js 22 before 22.22.3. The hook only wraps `http` and `https`, the
  modules the instrumentations patch; other imports are left alone.
- **A small SDK.** `@opentelemetry/sdk-node` is not used: it pulls in gRPC and protobuf
  exporters the BFF does not need. The tracer provider is wired by hand in
  `observability/tracing.ts`.
- **Off by default, cheap when off.** Without the SDK, the OpenTelemetry API returns no-op spans,
  so the tracing plugin costs next to nothing.

## Try it

### With Docker Compose (Jaeger)

`compose.yaml` has a `jaeger` service (`jaegertracing/jaeger:2.23.0`) under the
`observability` profile. It receives OTLP/HTTP on port 4318 inside the Compose network; only
the UI is published, on `127.0.0.1:${JAEGER_UI_PORT:-16686}`.

1. In `.env` next to `compose.yaml`:

   ```sh
   OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4318
   ```

2. Start the full stack with the profile:

   ```sh
   docker compose -f compose.yaml -f compose.backend.yaml --profile observability up --build
   ```

3. Use the app on http://localhost:3000, then open Jaeger on http://localhost:16686 and pick
   the service `booking-bff`.

Metrics (the BFF port is not published):

```sh
docker compose exec bff wget -qO- http://127.0.0.1:4000/metrics
```

`http://localhost:3000/metrics` does **not** reach the BFF: nginx only proxies `/graphql`, so
that URL serves the SPA.

### Locally, without Docker for the app

1. Start Jaeger:

   ```sh
   docker run --rm -p 127.0.0.1:16686:16686 -p 127.0.0.1:4318:4318 jaegertracing/jaeger:2.23.0
   ```

2. In `apps/bff/.env`:

   ```sh
   OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
   ```

3. `npm run dev`, use the app on http://localhost:5173, open http://localhost:16686.
   Metrics: http://localhost:4000/metrics.

## Security

`/metrics` has no authentication. It shows traffic, error rates and process details, so keep
it internal:

- In Docker it is internal already: the `bff` port is not published and nginx does not proxy
  `/metrics`.
- In a deployment, keep the BFF port (4000) private (no public port, firewall, or a private
  network for Prometheus). Expose only the `web` container.
- Or set `METRICS_ENABLED=false` if nothing scrapes it.

Traces contain operation names, URLs and error types (not GraphQL error messages, see above). The HTTP instrumentations are used
with their defaults, which do not record headers (cookies, the Bearer token) or bodies. Still,
send traces only to a collector you control.
