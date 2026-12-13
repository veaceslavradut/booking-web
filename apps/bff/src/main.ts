import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { createBookingApi } from './clients/bookingApi/client.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './logger.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const env = loadEnv();
const logger = createLogger(env);
const bookingApi = createBookingApi({
  baseUrl: env.bookingApiBaseUrl,
  timeoutMs: env.backendTimeoutMs,
});
const yoga = createApp({ env, logger, bookingApi });

const server = createServer((request, response) => {
  void yoga(request, response);
});

server.on('error', (error) => {
  logger.fatal({ err: error }, 'GraphQL BFF failed to start');
  process.exitCode = 1;
});

server.listen(env.port, () => {
  logger.info(
    { port: env.port, bookingApi: env.bookingApiBaseUrl, graphiql: env.graphiql },
    `GraphQL BFF listening on http://localhost:${env.port}/graphql`,
  );
});

function shutdown(signal: NodeJS.Signals) {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => {
    process.exit(1);
  }, 10_000).unref();
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
