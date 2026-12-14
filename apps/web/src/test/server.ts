import { setupServer } from 'msw/node';
import { adminHandlers } from './adminHandlers';
import { defaultHandlers } from './handlers';

export const server = setupServer(...defaultHandlers, ...adminHandlers);
