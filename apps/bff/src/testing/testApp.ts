import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../app.js';
import type { BookingApi, CallerContext } from '../clients/bookingApi/client.js';
import type { Metrics } from '../observability/metrics.js';
import { stubBookingApiFactory } from './bookingApiStub.js';

export interface TestAppOptions {
  metrics?: Metrics | undefined;
  /** Wraps the Yoga handler, e.g. to run it inside an HTTP server span. */
  wrap?: (handle: () => void, req: IncomingMessage, res: ServerResponse) => void;
}

/** The real app over a stubbed booking-api, served through a Node HTTP server. */
export function createTestApp(
  build: (caller: CallerContext) => Partial<BookingApi>,
  { metrics, wrap }: TestAppOptions = {},
) {
  const { factory } = stubBookingApiFactory(build);
  const yoga = createApp({
    env: {
      allowedOrigins: ['http://localhost:5173'],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy: false,
      graphiql: false,
      nodeEnv: 'test',
      logLevel: 'silent',
    },
    logger: pino({ level: 'silent' }),
    bookingApi: factory,
    metrics,
  });
  const server = createServer((req, res) => {
    const handle = () => {
      void yoga(req, res);
    };
    if (wrap) wrap(handle, req, res);
    else handle();
  });
  const graphql = (query: string, variables?: Record<string, unknown>) =>
    request(server)
      .post('/graphql')
      .set('Content-Type', 'application/json')
      .send({ query, variables });
  return { server, graphql };
}
