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

// Mirrors booking-api's CreateStaffRequest / UpdateStaffRequest.
const fullName = z.string().trim().min(1, 'Enter a name').max(100, 'Use at most 100 characters');

export const createStaffSchema = z.object({
  fullName,
  email: z
    .string()
    .trim()
    .pipe(z.email('Enter a valid email address').max(254, 'Use at most 254 characters')),
  // booking-api caps passwords at 72 bytes at sign-in, so keep new ones within that.
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters'),
  serviceIds: z.array(z.string()),
});

export const updateStaffSchema = z.object({
  fullName,
  active: z.boolean(),
  serviceIds: z.array(z.string()),
});

export type CreateStaffValues = z.infer<typeof createStaffSchema>;
export type UpdateStaffValues = z.infer<typeof updateStaffSchema>;

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** One row per day of the week, Monday first; days that are not worked are days off. */
export const workingHoursSchema = z.object({
  days: z
    .array(
      z.object({
        dayOfWeek: z.enum(DAYS_OF_WEEK),
        works: z.boolean(),
        startTime: z.string(),
        endTime: z.string(),
      }),
    )
    .length(7)
    .superRefine((days, ctx) => {
      days.forEach((day, index) => {
        if (!day.works) return;
        const startValid = TIME.test(day.startTime);
        const endValid = TIME.test(day.endTime);
        if (!startValid) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'startTime'],
            message: 'Enter a start time',
          });
        }
        if (!endValid) {
          ctx.addIssue({ code: 'custom', path: [index, 'endTime'], message: 'Enter an end time' });
        }
        // "HH:mm" strings compare in time order.
        if (startValid && endValid && day.startTime >= day.endTime) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'endTime'],
            message: 'End after the start time',
          });
        }
      });
    }),
});

export type WorkingHoursValues = z.infer<typeof workingHoursSchema>;
