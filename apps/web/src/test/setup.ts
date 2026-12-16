import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetMockAdmin } from './adminHandlers';
import { resetMockAssistant } from './assistantHandlers';
import { mockSession, resetMockBookings } from './handlers';
import { server } from './server';

// Under a full parallel run, the first render of a code-split page waits for Vite to transform
// it; the 1 s default made such tests flaky.
configure({ asyncUtilTimeout: 3000 });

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
