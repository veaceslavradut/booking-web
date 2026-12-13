import { CombinedError } from 'urql';
import { describe, expect, it } from 'vitest';
import { toAppError } from './errors';
import { formatDuration, formatPrice } from './format';
import { safeRedirectPath } from './redirect';

describe('toAppError', () => {
  it('keeps the code, message and field errors of a known error', () => {
    const error = new CombinedError({
      graphQLErrors: [
        {
          message: 'Request validation failed',
          extensions: { code: 'BAD_USER_INPUT', fieldErrors: { email: 'invalid' } },
        },
      ],
    });
    expect(toAppError(error)).toEqual({
      code: 'BAD_USER_INPUT',
      message: 'Request validation failed',
      fieldErrors: { email: 'invalid' },
    });
  });

  it('replaces technical messages with friendly ones', () => {
    const error = new CombinedError({
      graphQLErrors: [
        { message: 'Unexpected error.', extensions: { code: 'INTERNAL_SERVER_ERROR' } },
      ],
    });
    expect(toAppError(error).message).toBe('Something went wrong on our side. Please try again.');
  });

  it('treats unknown codes as internal errors and ignores malformed field errors', () => {
    const error = new CombinedError({
      graphQLErrors: [{ message: 'x', extensions: { code: 'WHAT', fieldErrors: { a: 1 } } }],
    });
    expect(toAppError(error)).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', fieldErrors: {} });
  });

  it('maps network failures', () => {
    const error = new CombinedError({ networkError: new TypeError('Failed to fetch') });
    expect(toAppError(error)).toMatchObject({ code: 'NETWORK_ERROR' });
  });
});

describe('format', () => {
  it.each([
    [20, '20 min'],
    [60, '1 h'],
    [90, '1 h 30 min'],
    [125, '2 h 5 min'],
  ])('formats %i minutes as %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });

  it('formats decimal strings as money', () => {
    expect(formatPrice('30.00', 'EUR')).toBe('€30.00');
    expect(formatPrice('1250.5', 'USD')).toBe('$1,250.50');
  });
});

describe('safeRedirectPath', () => {
  it.each(['/bookings', '/admin?tab=staff'])('allows the app path %s', (path) => {
    expect(safeRedirectPath(path, '/')).toBe(path);
  });

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    'https://evil.example',
    'bookings',
    42,
    null,
  ])('rejects %j', (path) => {
    expect(safeRedirectPath(path, '/')).toBe('/');
  });
});
