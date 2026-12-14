import { pino } from 'pino';
import { createApp } from '../app.js';
import type { BookingApi } from '../clients/bookingApi/client.js';
import { stubBookingApiFactory } from './bookingApiStub.js';

/** Runs one GraphQL operation through the real app against a stubbed booking-api. */
export async function executeGraphql(api: Partial<BookingApi>, query: string, variables?: object) {
  const { factory } = stubBookingApiFactory(() => api);
  const yoga = createApp({
    env: {
      allowedOrigins: [],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy: false,
      graphiql: false,
      nodeEnv: 'test',
      logLevel: 'silent',
    },
    logger: pino({ level: 'silent' }),
    bookingApi: factory,
  });
  const response = await yoga.fetch('http://bff.test/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await response.json()) as {
    data?: Record<string, unknown> | null;
    errors?: { message: string; extensions?: Record<string, unknown> }[];
  };
}
