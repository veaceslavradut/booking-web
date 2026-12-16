import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('uses development defaults', () => {
    expect(loadEnv({})).toEqual({
      nodeEnv: 'development',
      port: 4000,
      bookingApiBaseUrl: 'http://localhost:8080',
      allowedOrigins: ['http://localhost:5173'],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy: false,
      backendTimeoutMs: 10_000,
      logLevel: 'info',
      graphiql: true,
      metricsEnabled: true,
    });
  });

  it('hardens defaults in production', () => {
    const env = loadEnv({ NODE_ENV: 'production' });
    expect(env.sessionCookie.secure).toBe(true);
    expect(env.graphiql).toBe(false);
    // /metrics has no authentication: opt in where the port is private.
    expect(env.metricsEnabled).toBe(false);
    expect(loadEnv({ NODE_ENV: 'production', METRICS_ENABLED: 'true' }).metricsEnabled).toBe(true);
  });

  it('parses explicit values', () => {
    const env = loadEnv({
      PORT: '5000',
      BOOKING_API_BASE_URL: 'https://api.example.com/',
      BFF_ALLOWED_ORIGINS: 'https://a.example.com, https://b.example.com',
      SESSION_COOKIE_SECURE: 'true',
      TRUST_PROXY: 'true',
      GRAPHIQL: 'false',
    });
    expect(env).toMatchObject({
      port: 5000,
      bookingApiBaseUrl: 'https://api.example.com',
      allowedOrigins: ['https://a.example.com', 'https://b.example.com'],
      sessionCookie: { secure: true },
      trustProxy: true,
      graphiql: false,
    });
  });

  it.each([
    '',
    ' , ',
    '*',
    'https://app.example.com/',
    'https://app.example.com/path',
    'ftp://x.example',
  ])('rejects the unsafe origin list %j', (origins) => {
    expect(() => loadEnv({ BFF_ALLOWED_ORIGINS: origins })).toThrow(/BFF_ALLOWED_ORIGINS/);
  });

  it('fails fast with a readable message', () => {
    expect(() => loadEnv({ PORT: 'abc', BOOKING_API_BASE_URL: 'not a url' })).toThrow(
      /Invalid BFF environment[\s\S]*PORT[\s\S]*BOOKING_API_BASE_URL/,
    );
  });
});
