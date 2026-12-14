import { z } from 'zod';

// Mirrors booking-api's ServiceOfferingRequest constraints (see apps/bff/openapi).
export const serviceSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100, 'Use at most 100 characters'),
  description: z.string().trim().max(1000, 'Use at most 1000 characters'),
  durationMinutes: z
    .number({ error: 'Enter the duration in minutes' })
    .int('Use whole minutes')
    .min(5, 'Use at least 5 minutes')
    .max(480, 'Use at most 480 minutes (8 hours)'),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter an amount such as 30 or 30.50')
    // The Decimal scalar wants two fraction digits.
    .transform((value) => Number(value).toFixed(2)),
  active: z.boolean(),
});

export type ServiceFormInput = z.input<typeof serviceSchema>;
export type ServiceValues = z.output<typeof serviceSchema>;
