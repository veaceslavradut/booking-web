import { context, SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import type { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { httpFailure, serviceDto } from '../testing/bookingApiStub.js';
import { startInMemoryTracing } from '../testing/inMemoryTracing.js';
import { createTestApp } from '../testing/testApp.js';

const servicePage = {
  content: [serviceDto()],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
};

let tracing: ReturnType<typeof startInMemoryTracing>;
let exporter: InMemorySpanExporter;

beforeAll(() => {
  tracing = startInMemoryTracing();
  exporter = tracing.exporter;
});

afterEach(() => {
  exporter.reset();
});

afterAll(async () => {
  await tracing.stop();
});

const finishedSpan = (name: string) => {
  const span = exporter.getFinishedSpans().find((candidate) => candidate.name === name);
  if (!span) {
    const names = exporter.getFinishedSpans().map((candidate) => candidate.name);
    throw new Error(`No finished span "${name}" among [${names.join(', ')}]`);
  }
  return span;
};

describe('useGraphqlTracing', () => {
  it('creates a span per operation named after its type and root field', async () => {
    const { server } = createTestApp(() => ({
      listServices: () => Promise.resolve(servicePage),
    }));

    await request(server)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send({
        query: 'query PublicServices { services { items { id } } }',
        operationName: 'PublicServices',
      })
      .expect(200);

    const span = finishedSpan('query services');
    expect(span.attributes).toEqual({
      'graphql.operation.type': 'query',
      'graphql.root_field': 'services',
      'graphql.operation.name': 'PublicServices',
    });
    expect(span.status.code).toBe(SpanStatusCode.UNSET);
    expect(span.events).toEqual([]);
  });

  it('leaves out the operation name of anonymous operations', async () => {
    const { graphql } = createTestApp(() => ({
      listServices: () => Promise.resolve(servicePage),
    }));

    await graphql('{ services { items { id } } }').expect(200);

    expect(finishedSpan('query services').attributes).not.toHaveProperty('graphql.operation.name');
  });

  it('runs the execution inside the operation span, so backend calls become its children', async () => {
    let activeInBackendCall: Span | undefined;
    const { graphql } = createTestApp(() => ({
      listServices: () => {
        activeInBackendCall = trace.getActiveSpan();
        return trace.getTracer('test').startActiveSpan('GET /api/services', (child) => {
          child.end();
          return Promise.resolve(servicePage);
        });
      },
    }));

    await graphql('{ services { items { id } } }').expect(200);

    const operation = finishedSpan('query services');
    const backend = finishedSpan('GET /api/services');
    expect(activeInBackendCall?.spanContext().spanId).toBe(operation.spanContext().spanId);
    expect(backend.parentSpanContext?.spanId).toBe(operation.spanContext().spanId);
    expect(backend.spanContext().traceId).toBe(operation.spanContext().traceId);
  });

  it('marks the span as failed and records the error without its message', async () => {
    const failure = httpFailure(401, 'Invalid email or password');
    const { graphql } = createTestApp(() => ({ login: () => Promise.reject(failure) }));

    await graphql('mutation SignIn($input: LoginInput!) { login(input: $input) { id } }', {
      input: { email: 'customer@booking.local', password: 'wrong' },
    }).expect(200);

    const span = finishedSpan('mutation login');
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.attributes['graphql.error.count']).toBe(1);
    expect(span.events).toHaveLength(1);
    expect(span.events[0]?.name).toBe('graphql.error');
    expect(span.events[0]?.attributes).toEqual({
      'error.type': 'BookingApiError',
      'graphql.error.path': 'login',
      'booking_api.status': 401,
      'booking_api.error_kind': 'http',
    });
  });

  it('never puts variable values into the span (graphql-js quotes them in coercion errors)', async () => {
    const { graphql } = createTestApp(() => ({}));

    await graphql('mutation SignIn($input: LoginInput!) { login(input: $input) { id } }', {
      input: { email: 'customer@booking.local', password: 'hunter2-secret', extra: 1 },
    });

    const spans = exporter.getFinishedSpans();
    const recorded = JSON.stringify(
      spans.map((span) => ({ attributes: span.attributes, events: span.events })),
    );
    expect(recorded).not.toContain('hunter2-secret');
    expect(recorded).not.toContain('customer@booking.local');
  });

  it('records unexpected exceptions in full, with their stack', async () => {
    const { graphql } = createTestApp(() => ({
      listServices: () => Promise.reject(new TypeError('boom')),
    }));

    await graphql('{ services { items { id } } }');

    const span = finishedSpan('query services');
    const exception = span.events.find((event) => event.name === 'exception');
    expect(exception?.attributes?.['exception.type']).toBe('TypeError');
    expect(exception?.attributes?.['exception.message']).toBe('boom');
    expect(exception?.attributes?.['exception.stacktrace']).toEqual(expect.any(String));
  });

  it('records at most five exceptions but counts all errors', async () => {
    const { graphql } = createTestApp(() => ({
      getService: () => Promise.reject(httpFailure(403, 'Access denied')),
    }));

    await graphql(`
      {
        a: service(id: "1") {
          id
        }
        b: service(id: "2") {
          id
        }
        c: service(id: "3") {
          id
        }
        d: service(id: "4") {
          id
        }
        e: service(id: "5") {
          id
        }
        f: service(id: "6") {
          id
        }
      }
    `).expect(200);

    const span = finishedSpan('query service');
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(span.attributes['graphql.error.count']).toBe(6);
    expect(span.events).toHaveLength(5);
  });

  it('does not open an operation span when validation fails', async () => {
    const { graphql } = createTestApp(() => ({}));

    await graphql('{ noSuchField }');

    expect(exporter.getFinishedSpans()).toEqual([]);
  });

  it('names the active HTTP server span after the GraphQL route', async () => {
    const tracer = trace.getTracer('test-http');
    const { graphql } = createTestApp(
      () => ({ listServices: () => Promise.resolve(servicePage) }),
      {
        wrap: (handle, req, res) => {
          const server = tracer.startSpan(req.method ?? 'GET');
          res.on('finish', () => {
            server.end();
          });
          context.with(trace.setSpan(context.active(), server), handle);
        },
      },
    );

    await graphql('{ services { items { id } } }').expect(200);

    const server = finishedSpan('POST /graphql');
    expect(server.attributes['http.route']).toBe('/graphql');
    expect(finishedSpan('query services').parentSpanContext?.spanId).toBe(
      server.spanContext().spanId,
    );
  });

  it('leaves server spans of other routes alone', async () => {
    const tracer = trace.getTracer('test-http');
    const { server } = createTestApp(() => ({}), {
      wrap: (handle, _req, res) => {
        const span = tracer.startSpan('GET');
        res.on('finish', () => {
          span.end();
        });
        context.with(trace.setSpan(context.active(), span), handle);
      },
    });
    await request(server).get('/health').expect(200);

    const span = finishedSpan('GET');
    expect(span.attributes).not.toHaveProperty('http.route');
  });
});
