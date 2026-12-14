import {
  DateTimeScalar,
  DecimalScalar,
  LocalDateScalar,
  LocalTimeScalar,
} from '../../graphql/scalars.js';
import type { Resolvers } from '../generated/resolvers-types.js';
import { assistantMutations } from './assistant.js';
import { authMutations, authQueries } from './auth.js';
import { bookingMutations, bookingQueries } from './booking.js';
import { catalogMutations, catalogQueries } from './catalog.js';

export const resolvers: Resolvers = {
  DateTime: DateTimeScalar,
  Decimal: DecimalScalar,
  LocalTime: LocalTimeScalar,
  LocalDate: LocalDateScalar,
  Query: { ...authQueries, ...catalogQueries, ...bookingQueries },
  Mutation: { ...authMutations, ...catalogMutations, ...bookingMutations, ...assistantMutations },
};
