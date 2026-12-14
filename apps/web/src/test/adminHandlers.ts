import { HttpResponse } from 'msw';
import {
  AdminServiceQuery,
  AdminServicesQuery,
  AdminStaffListQuery,
  AdminStaffMemberQuery,
  CreateServiceMutation,
  CreateStaffMutation,
  DeactivateServiceMutation,
  DeactivateStaffMutation,
  ReplaceWorkingHoursMutation,
  UpdateServiceMutation,
  UpdateStaffMutation,
} from '../features/admin/api';
import type { AdminService, AdminStaff } from '../features/admin/types';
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

const weekdays = (startTime: string, endTime: string) =>
  (['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const).map((dayOfWeek) => ({
    dayOfWeek,
    startTime,
    endTime,
  }));

function seedStaff(): AdminStaff[] {
  return [
    {
      id: '1',
      fullName: 'Anna Novak',
      active: true,
      services: [
        { id: '1', name: 'Haircut' },
        { id: '3', name: 'Hair coloring' },
      ],
      workingHours: [
        ...weekdays('09:00', '17:00'),
        { dayOfWeek: 'SATURDAY', startTime: '10:00', endTime: '14:00' },
      ],
    },
    {
      id: '2',
      fullName: 'Mark Ellis',
      active: true,
      // Beard trim was deactivated after it was assigned.
      services: [
        { id: '1', name: 'Haircut' },
        { id: '4', name: 'Beard trim' },
      ],
      workingHours: weekdays('12:00', '20:00'),
    },
    { id: '3', fullName: 'Olga Rusu', active: false, services: [], workingHours: [] },
  ];
}

/** The catalog as an admin sees it, inactive entries included. Reset after every test. */
export const mockAdmin: { services: AdminService[]; staff: AdminStaff[]; nextId: number } = {
  services: seedServices(),
  staff: seedStaff(),
  nextId: 10,
};

export function resetMockAdmin() {
  mockAdmin.services = seedServices();
  mockAdmin.staff = seedStaff();
  mockAdmin.nextId = 10;
}

/** Mirrors booking-api: only existing, active services can be assigned. */
function assignServices(ids: readonly string[]) {
  const services = ids.map((id) => mockAdmin.services.find((service) => service.id === id));
  if (services.some((service) => !service?.active)) {
    return {
      error: graphqlError(
        'BAD_USER_INPUT',
        `Inactive services cannot be assigned: ${ids.join(', ')}`,
      ),
    };
  }
  return {
    services: services.flatMap((service) =>
      service ? [{ id: service.id, name: service.name }] : [],
    ),
  };
}

function replaceStaff(member: AdminStaff) {
  mockAdmin.staff = mockAdmin.staff.map((item) => (item.id === member.id ? member : item));
  return member;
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
  api.query(AdminStaffListQuery, () =>
    HttpResponse.json({
      data: {
        staff: { items: mockAdmin.staff, pageInfo: { totalElements: mockAdmin.staff.length } },
      },
    }),
  ),
  api.query(AdminStaffMemberQuery, ({ variables }) =>
    HttpResponse.json({
      data: { staffMember: mockAdmin.staff.find((member) => member.id === variables.id) ?? null },
    }),
  ),
  api.mutation(CreateStaffMutation, ({ variables: { input } }) => {
    if (input.email.toLowerCase() === 'anna@booking.local') {
      return graphqlError('CONFLICT', 'An account with this email already exists');
    }
    const assigned = assignServices(input.serviceIds);
    if (assigned.error) return assigned.error;
    const member: AdminStaff = {
      id: String(mockAdmin.nextId++),
      fullName: input.fullName.trim(),
      active: true,
      services: assigned.services,
      workingHours: [],
    };
    mockAdmin.staff = [...mockAdmin.staff, member];
    return HttpResponse.json({ data: { createStaff: member } });
  }),
  api.mutation(UpdateStaffMutation, ({ variables: { id, input } }) => {
    const current = mockAdmin.staff.find((member) => member.id === id);
    if (!current) return graphqlError('NOT_FOUND', `Staff member ${id} not found`);
    const assigned = assignServices(input.serviceIds);
    if (assigned.error) return assigned.error;
    const member = replaceStaff({
      ...current,
      fullName: input.fullName.trim(),
      active: input.active,
      services: assigned.services,
    });
    return HttpResponse.json({ data: { updateStaff: member } });
  }),
  api.mutation(DeactivateStaffMutation, ({ variables }) => {
    const current = mockAdmin.staff.find((member) => member.id === variables.id);
    if (!current) return graphqlError('NOT_FOUND', `Staff member ${variables.id} not found`);
    replaceStaff({ ...current, active: false });
    return HttpResponse.json({ data: { deactivateStaff: true } });
  }),
  api.mutation(ReplaceWorkingHoursMutation, ({ variables: { staffId, days } }) => {
    const current = mockAdmin.staff.find((member) => member.id === staffId);
    if (!current) return graphqlError('NOT_FOUND', `Staff member ${staffId} not found`);
    // GraphQL coerces a single input object to a one-item list.
    const workingHours = Array.isArray(days) ? days : [days];
    const member = replaceStaff({ ...current, workingHours });
    return HttpResponse.json({ data: { replaceWorkingHours: member } });
  }),
];
