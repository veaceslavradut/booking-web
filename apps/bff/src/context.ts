import type { IncomingMessage } from 'node:http';
import type { YogaInitialContext } from 'graphql-yoga';
import type { BookingApiFactory, CallerContext } from './clients/bookingApi/client.js';
import { createAssistantService, type AssistantService } from './services/assistantService.js';
import { createAuthService, type AuthService } from './services/authService.js';
import { createBookingService, type BookingService } from './services/bookingService.js';
import { createBusinessZoneCache } from './services/businessCalendar.js';
import { createCatalogService, type CatalogService } from './services/catalogService.js';
import { createCookieSession, type SessionCookieOptions } from './session.js';

/** What resolvers receive. Resolvers only talk to services, never to fetch or booking-api. */
export interface GraphQLContext {
  auth: AuthService;
  catalog: CatalogService;
  bookings: BookingService;
  assistant: AssistantService;
}

/** Added by the Node.js HTTP adapter. Absent when Yoga is called through `yoga.fetch`. */
export interface ServerContext {
  req?: IncomingMessage;
}

export interface ContextDeps {
  bookingApi: BookingApiFactory;
  sessionCookie: SessionCookieOptions;
  trustProxy: boolean;
}

export function resolveClientIp(
  request: Request,
  req: IncomingMessage | undefined,
  trustProxy: boolean,
): string | undefined {
  if (trustProxy) {
    // The rightmost entry is the one our proxy appended; entries to its left come from the client.
    const forwarded = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
  return req?.socket.remoteAddress;
}

export function createContextFactory(deps: ContextDeps) {
  const zoneCache = createBusinessZoneCache();
  return async ({ request, req }: YogaInitialContext & ServerContext): Promise<GraphQLContext> => {
    const session = createCookieSession(request, deps.sessionCookie);
    const caller: CallerContext = {
      token: await session.getToken(),
      clientIp: resolveClientIp(request, req, deps.trustProxy),
      onUnauthorized: () => session.clear(),
    };
    const api = deps.bookingApi.forCaller(caller);
    const anonymousApi = caller.token
      ? deps.bookingApi.forCaller({ clientIp: caller.clientIp })
      : api;
    return {
      auth: createAuthService({ api, anonymousApi, factory: deps.bookingApi, caller, session }),
      catalog: createCatalogService(api, caller.token ? anonymousApi : undefined),
      bookings: createBookingService(api, {
        anonymousApi: caller.token ? anonymousApi : undefined,
        zoneCache,
      }),
      assistant: createAssistantService(api),
    };
  };
}
