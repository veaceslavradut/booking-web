import { useCallback } from 'react';
import { useMutation } from 'urql';
import { browserTimeZone } from '../../../lib/dates';
import { toAppError, type AppError } from '../../../lib/errors';
import { AskAssistantMutation } from '../api';
import type { AssistantAnswer } from '../types';

export type AskResult =
  { answer: AssistantAnswer; error: null } | { answer: null; error: AppError };

/** Sends a free-text request; suggested times come back in the browser's time zone. */
export function useAskAssistant() {
  const [{ fetching }, execute] = useMutation(AskAssistantMutation);

  const ask = useCallback(
    async (message: string): Promise<AskResult> => {
      const result = await execute({ message, timeZone: browserTimeZone() });
      if (result.data) return { answer: result.data.askAssistant, error: null };
      return { answer: null, error: toAppError(result.error) };
    },
    [execute],
  );

  return { ask, asking: fetching };
}
