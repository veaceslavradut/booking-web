import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention';
import { useCookies } from '@whatwg-node/server-plugin-cookies';
import { createSchema, createYoga } from 'graphql-yoga';
import type { BookingApiFactory } from './clients/bookingApi/client.js';
import type { Env } from './config/env.js';
import { createContextFactory, type GraphQLContext, type ServerContext } from './context.js';
import { createMaskError } from './graphql/errors.js';
import type { Logger } from './logger.js';
import { resolvers } from './schema/resolvers/index.js';
import { typeDefs } from './schema/typeDefs.js';

/** Header browsers must send on "simple" (non-preflighted) requests such as GET. */
export const CSRF_HEADER = 'x-graphql-yoga-csrf';

export interface AppDeps {
  env: Pick<
    Env,
    'allowedOrigins' | 'sessionCookie' | 'trustProxy' | 'graphiql' | 'nodeEnv' | 'logLevel'
  >;
  logger: Logger;
  bookingApi: BookingApiFactory;
}

export function createApp({ env, logger, bookingApi }: AppDeps) {
  return createYoga<ServerContext, GraphQLContext>({
    schema: createSchema<GraphQLContext>({ typeDefs, resolvers }),
    graphqlEndpoint: '/graphql',
    healthCheckEndpoint: '/health',
    landingPage: false,
    graphiql: env.graphiql,
    logging: false,
    maskedErrors: { maskError: createMaskError(logger), isDev: env.nodeEnv === 'development' },
    cors: {
      origin: env.allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', CSRF_HEADER],
    },
    plugins: [useCookies(), useCSRFPrevention({ requestHeaders: [CSRF_HEADER] })],
    context: createContextFactory({
      bookingApi,
      sessionCookie: env.sessionCookie,
      trustProxy: env.trustProxy,
    }),
  });
}
