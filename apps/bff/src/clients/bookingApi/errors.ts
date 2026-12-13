import { z } from 'zod';

/** RFC 7807 problem details as returned by booking-api (plus its `errors` field map). */
const problemDetailSchema = z.looseObject({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.number().optional(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.record(z.string(), z.string()).optional(),
});

export type ProblemDetail = z.infer<typeof problemDetailSchema>;

export type BookingApiErrorKind = 'http' | 'unreachable' | 'timeout' | 'invalid-response';

/** Any failure talking to booking-api. `status` is the HTTP status, or 502/503/504 for transport errors. */
export class BookingApiError extends Error {
  override readonly name = 'BookingApiError';

  constructor(
    message: string,
    readonly status: number,
    readonly kind: BookingApiErrorKind,
    readonly problem?: ProblemDetail,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }

  /** Field name → message map from a 400 validation response. */
  get fieldErrors(): Record<string, string> {
    return this.problem?.errors ?? {};
  }
}

export function parseProblemDetail(body: unknown): ProblemDetail | undefined {
  const result = problemDetailSchema.safeParse(body);
  return result.success ? result.data : undefined;
}

export function httpError(status: number, body: unknown): BookingApiError {
  const problem = parseProblemDetail(body);
  const message =
    problem?.detail ?? problem?.title ?? `booking-api request failed with HTTP ${status}`;
  return new BookingApiError(message, status, 'http', problem);
}

export function transportError(cause: unknown): BookingApiError {
  if (cause instanceof DOMException && cause.name === 'TimeoutError') {
    return new BookingApiError('booking-api did not respond in time', 504, 'timeout', undefined, {
      cause,
    });
  }
  return new BookingApiError('booking-api is not reachable', 503, 'unreachable', undefined, {
    cause,
  });
}
