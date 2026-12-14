import type { MutationResolvers } from '../generated/resolvers-types.js';

export const assistantMutations: MutationResolvers = {
  askAssistant: (_parent, args, { assistant }) => assistant.ask(args),
};
