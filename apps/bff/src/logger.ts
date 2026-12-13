import { pino, type Logger } from 'pino';
import type { Env } from './config/env.js';

export type { Logger };

export function createLogger(env: Pick<Env, 'logLevel' | 'nodeEnv'>): Logger {
  return pino({
    level: env.logLevel,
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
