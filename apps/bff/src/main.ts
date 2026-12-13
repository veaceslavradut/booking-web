import { createServer } from 'node:http';
import { createSchema, createYoga } from 'graphql-yoga';
import type { AuthResponse, LoginInput, RegisterInput, UserResponse } from './auth.js';
import type {
  CreateStaffInput,
  PageResponse,
  Service,
  ServiceInput,
  Staff,
  UpdateStaffInput,
  WorkingHoursInput,
} from './catalog.js';
import { BackendError, backendRequest } from './rest.js';

interface GraphQLContext {
  authorization?: string;
}

function requireAuthorization(context: GraphQLContext): string {
  if (!context.authorization) throw new BackendError('Authentication required', 401);
  return context.authorization;
}

const schema = createSchema<GraphQLContext>({
  typeDefs: /* GraphQL */ `
    type AuthPayload {
      accessToken: String!
      tokenType: String!
      expiresIn: Int!
    }

    type User {
      id: ID!
      email: String!
      fullName: String!
      role: String!
      createdAt: String!
    }

    input RegisterInput {
      email: String!
      password: String!
      fullName: String!
    }

    input LoginInput {
      email: String!
      password: String!
    }

    type Service {
      id: ID!
      name: String!
      description: String
      durationMinutes: Int!
      price: Float!
      active: Boolean!
    }

    type StaffService {
      id: ID!
      name: String!
      durationMinutes: Int!
    }

    type WorkingHours {
      dayOfWeek: String!
      startTime: String!
      endTime: String!
    }

    type Staff {
      id: ID!
      fullName: String!
      active: Boolean!
      services: [StaffService!]!
      workingHours: [WorkingHours!]!
    }

    type PageInfo {
      page: Int!
      size: Int!
      totalElements: Int!
      totalPages: Int!
    }

    type ServicePage {
      items: [Service!]!
      pageInfo: PageInfo!
    }

    type StaffPage {
      items: [Staff!]!
      pageInfo: PageInfo!
    }

    input ServiceInput {
      name: String!
      description: String
      durationMinutes: Int!
      price: Float!
      active: Boolean
    }

    input CreateStaffInput {
      email: String!
      password: String!
      fullName: String!
      serviceIds: [ID!]!
    }

    input UpdateStaffInput {
      fullName: String!
      active: Boolean!
      serviceIds: [ID!]!
    }

    input WorkingHoursInput {
      dayOfWeek: String!
      startTime: String!
      endTime: String!
    }

    input WeeklyScheduleInput {
      days: [WorkingHoursInput!]!
    }

    type Query {
      health: String!
      me: User
      services(includeInactive: Boolean = false, page: Int = 0, size: Int = 20): ServicePage!
      service(id: ID!): Service
      staff(includeInactive: Boolean = false, page: Int = 0, size: Int = 20): StaffPage!
      staffMember(id: ID!): Staff
    }

    type Mutation {
      register(input: RegisterInput!): User!
      login(input: LoginInput!): AuthPayload!
      createService(input: ServiceInput!): Service!
      updateService(id: ID!, input: ServiceInput!): Service!
      deactivateService(id: ID!): Boolean!
      createStaff(input: CreateStaffInput!): Staff!
      updateStaff(id: ID!, input: UpdateStaffInput!): Staff!
      deactivateStaff(id: ID!): Boolean!
      replaceWorkingHours(staffId: ID!, input: WeeklyScheduleInput!): Staff!
    }
  `,
  resolvers: {
    Query: {
      health: () => 'ok',
      me: async (_root, _args, context) => {
        if (!context.authorization) return null;
        try {
          return await backendRequest<UserResponse>('/api/users/me', {
            headers: { Authorization: context.authorization },
          });
        } catch (error) {
          if (error instanceof BackendError && error.status === 401) return null;
          throw error;
        }
      },
      services: async (
        _root,
        args: { includeInactive: boolean; page: number; size: number },
        context,
      ) => {
        const includeInactive = context.authorization ? args.includeInactive : false;
        const query = new URLSearchParams({
          includeInactive: String(includeInactive),
          page: String(args.page),
          size: String(args.size),
        });
        const headers = context.authorization ? { Authorization: context.authorization } : {};
        const page = await backendRequest<PageResponse<Service>>(`/api/services?${query}`, {
          headers,
        });
        return {
          items: page.content,
          pageInfo: {
            page: page.page,
            size: page.size,
            totalElements: page.totalElements,
            totalPages: page.totalPages,
          },
        };
      },
      service: (_root, args: { id: string }) =>
        backendRequest<Service>(`/api/services/${encodeURIComponent(args.id)}`),
      staff: async (
        _root,
        args: { includeInactive: boolean; page: number; size: number },
        context,
      ) => {
        const includeInactive = context.authorization ? args.includeInactive : false;
        const query = new URLSearchParams({
          includeInactive: String(includeInactive),
          page: String(args.page),
          size: String(args.size),
        });
        const headers = context.authorization ? { Authorization: context.authorization } : {};
        const page = await backendRequest<PageResponse<Staff>>(`/api/staff?${query}`, { headers });
        return {
          items: page.content,
          pageInfo: {
            page: page.page,
            size: page.size,
            totalElements: page.totalElements,
            totalPages: page.totalPages,
          },
        };
      },
      staffMember: (_root, args: { id: string }) =>
        backendRequest<Staff>(`/api/staff/${encodeURIComponent(args.id)}`),
    },
    Mutation: {
      register: (_root, args: { input: RegisterInput }) =>
        backendRequest<UserResponse>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(args.input),
        }),
      login: (_root, args: { input: LoginInput }) =>
        backendRequest<AuthResponse>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(args.input),
        }),
      createService: (_root, args: { input: ServiceInput }, context) => {
        const authorization = requireAuthorization(context);
        return backendRequest<Service>('/api/services', {
          method: 'POST',
          headers: { Authorization: authorization },
          body: JSON.stringify(args.input),
        });
      },
      updateService: (_root, args: { id: string; input: ServiceInput }, context) => {
        const authorization = requireAuthorization(context);
        return backendRequest<Service>(`/api/services/${encodeURIComponent(args.id)}`, {
          method: 'PUT',
          headers: { Authorization: authorization },
          body: JSON.stringify(args.input),
        });
      },
      deactivateService: async (_root, args: { id: string }, context) => {
        const authorization = requireAuthorization(context);
        await backendRequest<undefined>(`/api/services/${encodeURIComponent(args.id)}`, {
          method: 'DELETE',
          headers: { Authorization: authorization },
        });
        return true;
      },
      createStaff: (_root, args: { input: CreateStaffInput }, context) => {
        const authorization = requireAuthorization(context);
        return backendRequest<Staff>('/api/staff', {
          method: 'POST',
          headers: { Authorization: authorization },
          body: JSON.stringify({ ...args.input, serviceIds: args.input.serviceIds.map(Number) }),
        });
      },
      updateStaff: (_root, args: { id: string; input: UpdateStaffInput }, context) => {
        const authorization = requireAuthorization(context);
        return backendRequest<Staff>(`/api/staff/${encodeURIComponent(args.id)}`, {
          method: 'PUT',
          headers: { Authorization: authorization },
          body: JSON.stringify({ ...args.input, serviceIds: args.input.serviceIds.map(Number) }),
        });
      },
      deactivateStaff: async (_root, args: { id: string }, context) => {
        const authorization = requireAuthorization(context);
        await backendRequest<undefined>(`/api/staff/${encodeURIComponent(args.id)}`, {
          method: 'DELETE',
          headers: { Authorization: authorization },
        });
        return true;
      },
      replaceWorkingHours: (
        _root,
        args: { staffId: string; input: { days: WorkingHoursInput[] } },
        context,
      ) => {
        const authorization = requireAuthorization(context);
        return backendRequest<Staff>(
          `/api/staff/${encodeURIComponent(args.staffId)}/working-hours`,
          {
            method: 'PUT',
            headers: { Authorization: authorization },
            body: JSON.stringify(args.input),
          },
        );
      },
    },
  },
});

const allowedOrigin = process.env.BFF_ALLOWED_ORIGIN ?? 'http://localhost:5173';

const yoga = createYoga<GraphQLContext>({
  schema,
  graphqlEndpoint: '/graphql',
  context: ({ request }) => ({ authorization: request.headers.get('authorization') ?? undefined }),
  maskedErrors: true,
  cors: {
    origin: [allowedOrigin],
    methods: ['POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  },
});

const server = createServer((request, response) => {
  void yoga(request, response);
});
const port = Number(process.env.PORT ?? 4000);
server.on('error', (error) => {
  console.error(`GraphQL BFF failed to start: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, () => {
  console.log(`GraphQL BFF listening on http://localhost:${port}/graphql`);
});
