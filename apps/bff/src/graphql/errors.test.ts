import { GraphQLError } from 'graphql';
import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import { InvalidInputError } from '../services/errors.js';
import { httpFailure } from '../testing/bookingApiStub.js';
import { createMaskError, toPublicError } from './errors.js';

describe('toPublicError', () => {
  it.each([
    [400, 'BAD_USER_INPUT'],
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [422, 'BAD_USER_INPUT'],
    [429, 'TOO_MANY_REQUESTS'],
  ])('maps HTTP %i to %s with the backend message', (status, code) => {
    expect(toPublicError(httpFailure(status, 'Backend says no'))).toEqual({
      code,
      message: 'Backend says no',
    });
  });

  it('keeps backend field errors', () => {
    expect(
      toPublicError(httpFailure(400, 'Request validation failed', { email: 'must be valid' })),
    ).toMatchObject({ fieldErrors: { email: 'must be valid' } });
  });

  it.each([
    httpFailure(502),
    httpFailure(503),
    new BookingApiError('down', 503, 'unreachable'),
    new BookingApiError('slow', 504, 'timeout'),
  ])('hides transport details behind BACKEND_UNAVAILABLE', (error) => {
    expect(toPublicError(error)).toMatchObject({ code: 'BACKEND_UNAVAILABLE' });
  });

  it('maps BFF input validation errors', () => {
    expect(toPublicError(new InvalidInputError('Invalid id', { id: 'bad' }))).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Invalid id',
      fieldErrors: { id: 'bad' },
    });
  });

  it('does not expose backend 500 errors or unknown errors', () => {
    expect(toPublicError(httpFailure(500, 'NullPointerException at ...'))).toBeUndefined();
    expect(toPublicError(new Error('boom'))).toBeUndefined();
  });
});

describe('createMaskError', () => {
  const logger = pino({ level: 'silent' });

  function mask(error: unknown, isDev = false): GraphQLError {
    const masked = createMaskError(logger)(error, 'Unexpected error.', isDev);
    if (!(masked instanceof GraphQLError)) throw new Error('Expected a GraphQLError');
    return masked;
  }

  it('returns errors raised by GraphQL itself unchanged', () => {
    const error = new GraphQLError('Required CSRF header(s) not present');
    expect(createMaskError(logger)(error, 'Unexpected error.')).toBe(error);
  });

  it('turns a resolver error into a public error with a code and the original path', () => {
    const wrapped = new GraphQLError('ignored', {
      path: ['login'],
      originalError: httpFailure(401, 'Invalid email or password'),
    });

    expect(mask(wrapped).toJSON()).toEqual({
      message: 'Invalid email or password',
      path: ['login'],
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });

  it('masks and logs unexpected errors', () => {
    const errorLog = vi.spyOn(logger, 'error');
    const wrapped = new GraphQLError('ignored', { originalError: new Error('secret detail') });

    expect(mask(wrapped).toJSON()).toEqual({
      message: 'Unexpected error.',
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
    expect(errorLog).toHaveBeenCalledOnce();
  });

  it('adds the original message in development', () => {
    expect(mask(new Error('secret detail'), true).extensions).toMatchObject({
      detail: 'secret detail',
    });
  });
});
