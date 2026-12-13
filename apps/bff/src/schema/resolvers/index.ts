import { DateTimeScalar, DecimalScalar, LocalTimeScalar } from '../../graphql/scalars.js';
import type { Resolvers } from '../generated/resolvers-types.js';
import { authMutations, authQueries } from './auth.js';
import { catalogMutations, catalogQueries } from './catalog.js';

export const resolvers: Resolvers = {
  DateTime: DateTimeScalar,
  Decimal: DecimalScalar,
  LocalTime: LocalTimeScalar,
  Query: { ...authQueries, ...catalogQueries },
  Mutation: { ...authMutations, ...catalogMutations },
};
