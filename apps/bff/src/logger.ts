import { trace } from '@opentelemetry/api';
import { pino, type Logger } from 'pino';
import type { Env } from './config/env.js';

export type { Logger };

export function createLogger(env: Pick<Env, 'logLevel' | 'nodeEnv'>): Logger {
  return pino({
    level: env.logLevel,
    // Correlates log lines with traces; a no-op unless tracing is on (instrumentation.ts).
    mixin() {
      const context = trace.getActiveSpan()?.spanContext();
      return context ? { trace_id: context.traceId, span_id: context.spanId } : {};
    },
    redact: [
      'token',
      'accessToken',
      'password',
      '*.token',
      '*.accessToken',
      '*.password',
      'headers.authorization',
      'headers.cookie',
      '*.headers.authorization',
      '*.headers.cookie',
    ],
    ...(env.nodeEnv === 'development'
      ? { transport: { target: 'pino-pretty', options: { colorize: true } } }
      : {}),
  });
}
