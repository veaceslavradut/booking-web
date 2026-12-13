import { GraphQLError } from 'graphql';
import type { MaskError } from 'graphql-yoga';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import type { Logger } from '../logger.js';
import { InvalidInputError, SignInRequiredError } from '../services/errors.js';

/** Values of `extensions.code` the web app can rely on. */
export type ErrorCode =
  | 'BAD_USER_INPUT'
  | 'SIGN_IN_REQUIRED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'TOO_MANY_REQUESTS'
  | 'BACKEND_UNAVAILABLE'
  | 'INTERNAL_SERVER_ERROR';

export interface PublicError {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
}

const statusCodes: Partial<Record<number, ErrorCode>> = {
  400: 'BAD_USER_INPUT',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'BAD_USER_INPUT',
  429: 'TOO_MANY_REQUESTS',
};

/** Maps a known error to what the client may see, or undefined for anything unexpected. */
export function toPublicError(error: unknown): PublicError | undefined {
  if (error instanceof InvalidInputError) {
    return { code: 'BAD_USER_INPUT', message: error.message, fieldErrors: error.fieldErrors };
  }
  if (error instanceof SignInRequiredError) {
    return { code: 'SIGN_IN_REQUIRED', message: error.message };
  }
  if (!(error instanceof BookingApiError)) return undefined;

  if (error.kind !== 'http' || error.status === 502 || error.status === 503) {
    return {
      code: 'BACKEND_UNAVAILABLE',
      message: 'The booking service is temporarily unavailable. Please try again.',
    };
  }
  const code = statusCodes[error.status];
  if (!code) return undefined;
  const fieldErrors = error.fieldErrors;
  return {
    code,
    message: error.message,
    ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
  };
}

export function createMaskError(logger: Logger): MaskError {
  return (error, message, isDev) => {
    const graphQLError = error instanceof GraphQLError ? error : undefined;
    const original = graphQLError ? graphQLError.originalError : error;
    // Errors raised by GraphQL itself (validation, CSRF, scalar parsing) are already safe.
    if (graphQLError && (!original || original instanceof GraphQLError)) return graphQLError;

    const path = graphQLError?.path;
    const publicError = toPublicError(original);
    if (publicError) {
      if (publicError.code === 'BACKEND_UNAVAILABLE') {
        logger.error({ err: original, path }, 'booking-api unavailable');
      }
      return new GraphQLError(publicError.message, {
        path,
        extensions: {
          code: publicError.code,
          ...(publicError.fieldErrors ? { fieldErrors: publicError.fieldErrors } : {}),
        },
      });
    }

    logger.error({ err: original, path }, 'Unexpected resolver error');
    return new GraphQLError(message, {
      path,
      extensions: {
        code: 'INTERNAL_SERVER_ERROR',
        ...(isDev && original instanceof Error ? { detail: original.message } : {}),
      },
    });
  };
}
