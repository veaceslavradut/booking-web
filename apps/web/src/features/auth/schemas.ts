import { z } from 'zod';

// Mirrors booking-api's LoginRequest/RegisterRequest constraints (see apps/bff/openapi).
const email = z
  .string()
  .trim()
  .pipe(z.email('Enter a valid email address').max(254, 'Use at most 254 characters'));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(72, 'Use at most 72 characters'),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter your name').max(100, 'Use at most 100 characters'),
  email,
  // booking-api accepts longer passwords at registration but rejects them at login.
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters'),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
