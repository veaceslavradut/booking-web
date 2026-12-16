import { Writable } from 'node:stream';
import { trace } from '@opentelemetry/api';
import type * as Pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startInMemoryTracing } from './testing/inMemoryTracing.js';

// createLogger always writes to stdout; capture its lines by handing pino a destination stream.
const lines: string[] = [];
const destination = new Writable({
  write(chunk: Buffer | string, _encoding, callback) {
    lines.push(chunk.toString());
    callback();
  },
});

vi.mock('pino', async (importOriginal) => {
  const actual = await importOriginal<typeof Pino>();
  const pino = (options: Pino.LoggerOptions) => actual.pino(options, destination);
  return { ...actual, pino, default: pino };
});

const { createLogger } = await import('./logger.js');

const logged = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);

let tracing: ReturnType<typeof startInMemoryTracing>;

beforeAll(() => {
  tracing = startInMemoryTracing();
});

beforeEach(() => {
  lines.length = 0;
});

afterAll(async () => {
  await tracing.stop();
});

describe('createLogger', () => {
  it('adds the trace and span id of the active span', () => {
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'test' });

    const ids = trace.getTracer('test').startActiveSpan('operation', (span) => {
      logger.info('inside a span');
      span.end();
      return span.spanContext();
    });

    expect(logged()).toEqual([
      expect.objectContaining({
        msg: 'inside a span',
        trace_id: ids.traceId,
        span_id: ids.spanId,
      }),
    ]);
  });

  it('adds no trace fields outside a span', () => {
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'test' });

    logger.info('no span');

    const [line] = logged();
    expect(line).toMatchObject({ msg: 'no span' });
    expect(line).not.toHaveProperty('trace_id');
    expect(line).not.toHaveProperty('span_id');
  });

  it('still redacts secrets', () => {
    const logger = createLogger({ logLevel: 'info', nodeEnv: 'test' });

    logger.info(
      { password: 'Customer123!', headers: { cookie: 'booking_session=jwt' } },
      'login attempt',
    );

    expect(lines.join('')).not.toContain('Customer123!');
    expect(lines.join('')).not.toContain('booking_session=jwt');
  });
});
