import type { CombinedError } from 'urql';
import type { ErrorCode } from '../gql/enums';

export type AppErrorCode = ErrorCode | 'NETWORK_ERROR';

/** An API failure in the shape the UI needs. */
export interface AppError {
  code: AppErrorCode;
  message: string;
  /** Field name → message, from backend validation. */
  fieldErrors: Record<string, string>;
}

// A Record makes the compiler flag a code that the BFF schema adds but this list misses.
const KNOWN_CODES: Record<ErrorCode, true> = {
  BAD_USER_INPUT: true,
  SIGN_IN_REQUIRED: true,
  UNAUTHENTICATED: true,
  FORBIDDEN: true,
  NOT_FOUND: true,
  CONFLICT: true,
  TOO_MANY_REQUESTS: true,
  BACKEND_UNAVAILABLE: true,
  INTERNAL_SERVER_ERROR: true,
};
const ERROR_CODES = new Set<string>(Object.keys(KNOWN_CODES));

/** Messages for codes whose server message is not meant for end users. */
const FRIENDLY_MESSAGES: Partial<Record<AppErrorCode, string>> = {
  NETWORK_ERROR: 'We could not reach the server. Check your connection and try again.',
  BACKEND_UNAVAILABLE: 'The booking service is temporarily unavailable. Please try again shortly.',
  INTERNAL_SERVER_ERROR: 'Something went wrong on our side. Please try again.',
  TOO_MANY_REQUESTS: 'Too many attempts. Please wait a minute and try again.',
  FORBIDDEN: 'You do not have permission to do that.',
};

function isRecordOfStrings(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}

/** Maps a failed operation; `undefined` (no data and no error) becomes a generic failure. */
export function toAppError(error: CombinedError | undefined): AppError {
  if (!error) {
    return {
      code: 'INTERNAL_SERVER_ERROR',
      message: FRIENDLY_MESSAGES.INTERNAL_SERVER_ERROR ?? '',
      fieldErrors: {},
    };
  }
  if (error.networkError || error.graphQLErrors.length === 0) {
    return {
      code: 'NETWORK_ERROR',
      message: FRIENDLY_MESSAGES.NETWORK_ERROR ?? '',
      fieldErrors: {},
    };
  }
  const [first] = error.graphQLErrors;
  const rawCode = first?.extensions.code;
  const code: AppErrorCode =
    typeof rawCode === 'string' && ERROR_CODES.has(rawCode)
      ? (rawCode as ErrorCode)
      : 'INTERNAL_SERVER_ERROR';
  const fieldErrors = first?.extensions.fieldErrors;
  return {
    code,
    message: FRIENDLY_MESSAGES[code] ?? first?.message ?? 'Request failed',
    fieldErrors: isRecordOfStrings(fieldErrors) ? fieldErrors : {},
  };
}

export function hasErrorCode(error: CombinedError | undefined, code: ErrorCode): boolean {
  return error?.graphQLErrors.some((entry) => entry.extensions.code === code) ?? false;
}
