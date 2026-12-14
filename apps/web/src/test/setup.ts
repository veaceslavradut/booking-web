import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetMockAdmin } from './adminHandlers';
import { resetMockAssistant } from './assistantHandlers';
import { mockSession, resetMockBookings } from './handlers';
import { server } from './server';

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  mockSession.user = null;
  resetMockBookings();
  resetMockAdmin();
  resetMockAssistant();
});

afterAll(() => {
  server.close();
});
