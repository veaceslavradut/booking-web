import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { AppError } from './errors';

/**
 * Shows backend validation errors next to the matching inputs.
 * Returns true when every field error found an input, so no generic message is needed.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: AppError,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): boolean {
  const entries = Object.entries(error.fieldErrors);
  if (entries.length === 0) return false;
  let allMatched = true;
  let focused = false;
  for (const [field, message] of entries) {
    const match = fields.find((name) => name === field);
    if (match) {
      setError(match, { type: 'server', message }, { shouldFocus: !focused });
      focused = true;
    } else {
      allMatched = false;
    }
  }
  return allMatched;
}
