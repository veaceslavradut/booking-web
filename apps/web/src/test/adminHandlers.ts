import { HttpResponse } from 'msw';
import {
  AdminServiceQuery,
  AdminServicesQuery,
  CreateServiceMutation,
  DeactivateServiceMutation,
  UpdateServiceMutation,
} from '../features/admin/api';
import type { AdminService } from '../features/admin/types';
import type { ServiceInput } from '../gql/graphql';
import { api, graphqlError } from './handlers';

function seedServices(): AdminService[] {
  return [
    {
      id: '1',
      name: 'Haircut',
      description: 'Wash, cut and style.',
      durationMinutes: 45,
      price: '30.00',
      active: true,
    },
    {
      id: '3',
      name: 'Hair coloring',
      description: null,
      durationMinutes: 90,
      price: '70.00',
      active: true,
    },
    {
      id: '4',
      name: 'Beard trim',
      description: null,
      durationMinutes: 20,
      price: '15.00',
      active: false,
    },
  ];
}

/** The catalog as an admin sees it, inactive entries included. Reset after every test. */
export const mockAdmin: { services: AdminService[]; nextId: number } = {
  services: seedServices(),
  nextId: 10,
};

export function resetMockAdmin() {
  mockAdmin.services = seedServices();
  mockAdmin.nextId = 10;
}

/** Mirrors booking-api: service names are unique, ignoring case. */
function duplicateName(input: ServiceInput, exceptId?: string) {
  const taken = mockAdmin.services.some(
    (service) =>
      service.id !== exceptId && service.name.toLowerCase() === input.name.trim().toLowerCase(),
  );
  return taken ? graphqlError('CONFLICT', `A service named '${input.name}' already exists`) : null;
}

export const adminHandlers = [
  api.query(AdminServicesQuery, () =>
    HttpResponse.json({
      data: {
        services: {
          items: mockAdmin.services,
          pageInfo: { totalElements: mockAdmin.services.length },
        },
      },
    }),
  ),
  api.query(AdminServiceQuery, ({ variables }) =>
    HttpResponse.json({
      data: { service: mockAdmin.services.find((service) => service.id === variables.id) ?? null },
    }),
  ),
  api.mutation(CreateServiceMutation, ({ variables: { input } }) => {
    const conflict = duplicateName(input);
    if (conflict) return conflict;
    const service: AdminService = {
      id: String(mockAdmin.nextId++),
      name: input.name.trim(),
      description: input.description ?? null,
      durationMinutes: input.durationMinutes,
      price: input.price,
      active: input.active ?? true,
    };
    mockAdmin.services = [...mockAdmin.services, service];
    return HttpResponse.json({ data: { createService: service } });
  }),
  api.mutation(UpdateServiceMutation, ({ variables: { id, input } }) => {
    const current = mockAdmin.services.find((service) => service.id === id);
    if (!current) return graphqlError('NOT_FOUND', `Service ${id} not found`);
    const conflict = duplicateName(input, id);
    if (conflict) return conflict;
    const service: AdminService = {
      id,
      name: input.name.trim(),
      description: input.description ?? null,
      durationMinutes: input.durationMinutes,
      price: input.price,
      active: input.active ?? current.active,
    };
    mockAdmin.services = mockAdmin.services.map((item) => (item.id === id ? service : item));
    return HttpResponse.json({ data: { updateService: service } });
  }),
  api.mutation(DeactivateServiceMutation, ({ variables }) => {
    const current = mockAdmin.services.find((service) => service.id === variables.id);
    if (!current) return graphqlError('NOT_FOUND', `Service ${variables.id} not found`);
    mockAdmin.services = mockAdmin.services.map((item) =>
      item.id === variables.id ? { ...item, active: false } : item,
    );
    return HttpResponse.json({ data: { deactivateService: true } });
  }),
];
