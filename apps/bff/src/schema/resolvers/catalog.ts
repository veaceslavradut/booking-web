import type { MutationResolvers, QueryResolvers } from '../generated/resolvers-types.js';

export const catalogQueries: QueryResolvers = {
  services: (_parent, args, { catalog }) => catalog.listServices(args),
  service: (_parent, { id }, { catalog }) => catalog.getService(id),
  staff: (_parent, args, { catalog }) => catalog.listStaff(args),
  staffMember: (_parent, { id }, { catalog }) => catalog.getStaff(id),
};

export const catalogMutations: MutationResolvers = {
  createService: (_parent, { input }, { catalog }) => catalog.createService(input),
  updateService: (_parent, { id, input }, { catalog }) => catalog.updateService(id, input),
  deactivateService: (_parent, { id }, { catalog }) => catalog.deactivateService(id),
  createStaff: (_parent, { input }, { catalog }) => catalog.createStaff(input),
  updateStaff: (_parent, { id, input }, { catalog }) => catalog.updateStaff(id, input),
  deactivateStaff: (_parent, { id }, { catalog }) => catalog.deactivateStaff(id),
  replaceWorkingHours: (_parent, { staffId, days }, { catalog }) =>
    catalog.replaceWorkingHours(staffId, days),
};
