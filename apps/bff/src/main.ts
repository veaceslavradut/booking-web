import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { createBookingApi } from './clients/bookingApi/client.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './logger.js';
import { backendMetricsMiddleware, createMetrics } from './observability/metrics.js';
import { runShutdownHooks } from './observability/shutdown.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const env = loadEnv();
const logger = createLogger(env);
const metrics = env.metricsEnabled ? createMetrics() : undefined;
const bookingApi = createBookingApi({
  baseUrl: env.bookingApiBaseUrl,
  timeoutMs: env.backendTimeoutMs,
  ...(metrics ? { middleware: [backendMetricsMiddleware(metrics)] } : {}),
});
const yoga = createApp({ env, logger, bookingApi, metrics });

const server = createServer((request, response) => {
  void yoga(request, response);
});

server.on('error', (error) => {
  logger.fatal({ err: error }, 'GraphQL BFF failed to start');
  process.exitCode = 1;
});

server.listen(env.port, () => {
  logger.info(
    {
      port: env.port,
      bookingApi: env.bookingApiBaseUrl,
      graphiql: env.graphiql,
      metrics: env.metricsEnabled,
    },
    `GraphQL BFF listening on http://localhost:${env.port}/graphql`,
  );
});

const FLUSH_TIMEOUT_MS = 3_000;

function shutdown(signal: NodeJS.Signals) {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    // Flush pending traces before exiting, within its own bound so the forced exit below
    // never cuts an export off halfway.
    const flushed = runShutdownHooks();
    const bound = new Promise((resolve) => setTimeout(resolve, FLUSH_TIMEOUT_MS).unref());
    void Promise.race([flushed, bound]).finally(() => {
      process.exit(0);
    });
  });
  setTimeout(() => {
    process.exit(1);
  }, 10_000).unref();
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
