import { z } from 'zod';

/** booking-api's limit for an assistant request. */
export const MAX_REQUEST_LENGTH = 500;

export const assistantSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Describe what you would like to book')
    .max(MAX_REQUEST_LENGTH, `Use at most ${MAX_REQUEST_LENGTH} characters`),
});

export type AssistantValues = z.infer<typeof assistantSchema>;
