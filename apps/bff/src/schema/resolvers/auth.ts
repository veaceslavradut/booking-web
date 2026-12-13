import type { MutationResolvers, QueryResolvers } from '../generated/resolvers-types.js';

export const authQueries: QueryResolvers = {
  me: (_parent, _args, { auth }) => auth.me(),
};

export const authMutations: MutationResolvers = {
  login: (_parent, { input }, { auth }) => auth.login(input),
  register: (_parent, { input }, { auth }) => auth.register(input),
  logout: (_parent, _args, { auth }) => auth.logout(),
};
