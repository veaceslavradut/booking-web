import { z } from 'zod';

function isExactOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  BOOKING_API_BASE_URL: z.url().default('http://localhost:8080'),
  /** Comma-separated list of browser origins allowed to call the BFF with credentials. */
  BFF_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    // An empty list or "*" would make CORS reflect any origin together with credentials.
    .refine((origins) => origins.length > 0, 'At least one origin is required')
    .refine(
      (origins) => origins.every(isExactOrigin),
      'Each entry must be an exact http(s) origin such as https://app.example.com (no "*", path or trailing slash)',
    ),
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, digits, "_" or "-"')
    .default('booking_session'),
  /** Defaults to true in production. Browsers drop Secure cookies on plain http://localhost. */
  SESSION_COOKIE_SECURE: booleanString.optional(),
  /** Set to true only when the BFF runs behind a reverse proxy that sets X-Forwarded-For. */
  TRUST_PROXY: booleanString.default(false),
  BACKEND_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Defaults to true outside production. */
  GRAPHIQL: booleanString.optional(),
  /**
   * Prometheus metrics on GET /metrics, without authentication. Defaults to true outside
   * production; enable it in production only where the BFF port is private (as in Compose).
   */
  METRICS_ENABLED: booleanString.optional(),
});

export interface Env {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  bookingApiBaseUrl: string;
  allowedOrigins: string[];
  sessionCookie: { name: string; secure: boolean };
  trustProxy: boolean;
  backendTimeoutMs: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  graphiql: boolean;
  metricsEnabled: boolean;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid BFF environment:\n${z.prettifyError(parsed.error)}`);
  }
  const raw = parsed.data;
  const isProduction = raw.NODE_ENV === 'production';
  return {
    nodeEnv: raw.NODE_ENV,
    port: raw.PORT,
    bookingApiBaseUrl: raw.BOOKING_API_BASE_URL.replace(/\/+$/, ''),
    allowedOrigins: raw.BFF_ALLOWED_ORIGINS,
    sessionCookie: {
      name: raw.SESSION_COOKIE_NAME,
      secure: raw.SESSION_COOKIE_SECURE ?? isProduction,
    },
    trustProxy: raw.TRUST_PROXY,
    backendTimeoutMs: raw.BACKEND_TIMEOUT_MS,
    logLevel: raw.LOG_LEVEL,
    graphiql: raw.GRAPHIQL ?? !isProduction,
    metricsEnabled: raw.METRICS_ENABLED ?? !isProduction,
  };
}
