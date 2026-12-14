import { setupServer } from 'msw/node';
import { adminHandlers } from './adminHandlers';
import { assistantHandlers } from './assistantHandlers';
import { defaultHandlers } from './handlers';

export const server = setupServer(...defaultHandlers, ...adminHandlers, ...assistantHandlers);
