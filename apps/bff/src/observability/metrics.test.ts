import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createBookingApi } from '../clients/bookingApi/client.js';
import { authDto, httpFailure, serviceDto, userDto } from '../testing/bookingApiStub.js';
import { createTestApp } from '../testing/testApp.js';
import { backendMetricsMiddleware, createMetrics, type Metrics } from './metrics.js';

const servicePage = {
  content: [serviceDto()],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
};

const LOGIN = /* GraphQL */ `
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      id
    }
  }
`;

/** Number of observations per label set of a histogram, from its `_count` series. */
async function observationCounts(histogram: Metrics['graphqlOperations' | 'backendRequests']) {
  const { values } = await histogram.get();
  return values
    .filter((value) => value.metricName?.endsWith('_count'))
    .map(({ labels, value }) => ({ labels, value }));
}

async function errorCounts(metrics: Metrics) {
  const { values } = await metrics.graphqlErrors.get();
  return values.map(({ labels, value }) => ({ labels, value }));
}

describe('GraphQL metrics', () => {
  it('times a successful query by operation type, root field and outcome', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { graphql } = createTestApp(
      () => ({ listServices: () => Promise.resolve(servicePage) }),
      { metrics },
    );

    const response = await graphql('query Anything { services { items { id } } }');

    expect(response.body).not.toHaveProperty('errors');
    expect(await observationCounts(metrics.graphqlOperations)).toEqual([
      {
        labels: { operation_type: 'query', root_field: 'services', outcome: 'success' },
        value: 1,
      },
    ]);
    expect(await errorCounts(metrics)).toEqual([]);
  });

  it('counts a backend 401 by the code the client receives, not as an internal error', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { graphql } = createTestApp(
      () => ({ login: () => Promise.reject(httpFailure(401, 'Invalid email or password')) }),
      { metrics },
    );

    const response = await graphql(LOGIN, {
      input: { email: 'customer@booking.local', password: 'wrong-password' },
    });

    expect(response.body).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHENTICATED' } }] });
    expect(await errorCounts(metrics)).toEqual([{ labels: { code: 'UNAUTHENTICATED' }, value: 1 }]);
    expect(await observationCounts(metrics.graphqlOperations)).toEqual([
      {
        labels: { operation_type: 'mutation', root_field: 'login', outcome: 'error' },
        value: 1,
      },
    ]);
  });

  it('counts unexpected resolver failures as INTERNAL_SERVER_ERROR', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { graphql } = createTestApp(
      () => ({ listServices: () => Promise.reject(new Error('boom')) }),
      { metrics },
    );

    await graphql('{ services { items { id } } }');

    expect(await errorCounts(metrics)).toEqual([
      { labels: { code: 'INTERNAL_SERVER_ERROR' }, value: 1 },
    ]);
  });

  it('counts a validation failure once and does not time an execution that never ran', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { graphql } = createTestApp(() => ({}), { metrics });

    const response = await graphql('{ noSuchField }');

    expect(response.body).toMatchObject({
      errors: [{ extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }],
    });
    expect(await errorCounts(metrics)).toEqual([
      { labels: { code: 'GRAPHQL_VALIDATION_FAILED' }, value: 1 },
    ]);
    expect(await observationCounts(metrics.graphqlOperations)).toEqual([]);
  });

  it("counts Yoga's own request errors (no code, HTTP 400) as BAD_REQUEST", async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { server } = createTestApp(() => ({}), { metrics });

    await request(server).post('/graphql').set('Content-Type', 'application/json').send({});

    expect(await errorCounts(metrics)).toEqual([{ labels: { code: 'BAD_REQUEST' }, value: 1 }]);
  });

  it('counts parse failures', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { graphql } = createTestApp(() => ({}), { metrics });

    await graphql('{ services {');

    expect(await errorCounts(metrics)).toEqual([
      { labels: { code: 'GRAPHQL_PARSE_FAILED' }, value: 1 },
    ]);
  });
});

describe('GET /metrics', () => {
  it('serves the registry as Prometheus text without the CSRF header', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { server, graphql } = createTestApp(() => ({ me: () => Promise.resolve(userDto()) }), {
      metrics,
    });
    await graphql('{ me { id } }');

    const response = await request(server).get('/metrics').expect(200);

    expect(response.headers['content-type']).toBe(metrics.registry.contentType);
    expect(response.text).toContain('# TYPE bff_graphql_operation_duration_seconds histogram');
    expect(response.text).toMatch(
      /bff_graphql_operation_duration_seconds_count\{[^}]*operation_type="query",root_field="me",outcome="success"[^}]*\} 1/,
    );
    expect(response.text).toContain('service="booking-bff"');
    expect(response.text).toContain('# TYPE bff_graphql_errors_total counter');
    expect(response.text).toContain('# TYPE bff_backend_request_duration_seconds histogram');
  });

  it('includes Node.js process metrics when default metrics are on', async () => {
    const metrics = createMetrics();
    const { server } = createTestApp(() => ({}), { metrics });

    const response = await request(server).get('/metrics').expect(200);

    expect(response.text).toContain('process_cpu_user_seconds_total');
  });

  it('rejects other methods with 405 and an Allow header', async () => {
    const metrics = createMetrics({ defaultMetrics: false });
    const { server } = createTestApp(() => ({}), { metrics });

    const response = await request(server).post('/metrics').send('x').expect(405);

    expect(response.headers.allow).toBe('GET');
    expect(response.text).not.toContain('bff_');
  });

  it('is not served when metrics are disabled', async () => {
    const { server } = createTestApp(() => ({}));

    const response = await request(server).get('/metrics');

    expect(response.status).toBe(404);
    expect(response.text).not.toContain('bff_graphql');
  });
});

describe('backendMetricsMiddleware', () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  function setup(fetch: (request: Request) => Promise<Response>) {
    const metrics = createMetrics({ defaultMetrics: false });
    const api = createBookingApi({
      baseUrl: 'http://api.test',
      timeoutMs: 1000,
      fetch: vi.fn(fetch),
      middleware: [backendMetricsMiddleware(metrics)],
    }).forCaller({ token: 'jwt' });
    return { metrics, api };
  }

  it('records successful calls by method, path template and status', async () => {
    const { metrics, api } = setup(() => Promise.resolve(json(serviceDto({ id: 42 }))));

    await api.getService(42);

    expect(await observationCounts(metrics.backendRequests)).toEqual([
      { labels: { method: 'GET', route: '/api/services/{id}', status: '200' }, value: 1 },
    ]);
  });

  it('records error statuses', async () => {
    const { metrics, api } = setup(() =>
      Promise.resolve(json({ status: 404, detail: 'Service 42 not found' }, 404)),
    );

    await expect(api.getService(42)).rejects.toMatchObject({ status: 404 });

    expect(await observationCounts(metrics.backendRequests)).toEqual([
      { labels: { method: 'GET', route: '/api/services/{id}', status: '404' }, value: 1 },
    ]);
  });

  it('records "error" when the request fails without a response', async () => {
    const { metrics, api } = setup(() => Promise.reject(new TypeError('fetch failed')));

    await expect(api.login({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({
      kind: 'unreachable',
    });

    expect(await observationCounts(metrics.backendRequests)).toEqual([
      { labels: { method: 'POST', route: '/api/auth/login', status: 'error' }, value: 1 },
    ]);
  });

  it('keeps concurrent requests apart', async () => {
    const { metrics, api } = setup((request) =>
      Promise.resolve(
        request.url.endsWith('/7')
          ? json({ status: 404, detail: 'not found' }, 404)
          : json(authDto()),
      ),
    );

    await Promise.allSettled([api.getService(7), api.login({ email: 'a@b.c', password: 'x' })]);

    const counts = await observationCounts(metrics.backendRequests);
    expect(counts).toHaveLength(2);
    expect(counts).toEqual(
      expect.arrayContaining([
        { labels: { method: 'GET', route: '/api/services/{id}', status: '404' }, value: 1 },
        { labels: { method: 'POST', route: '/api/auth/login', status: '200' }, value: 1 },
      ]),
    );
  });
});
