import { createServer } from 'node:http';
import { createSchema, createYoga } from 'graphql-yoga';
import type { AuthResponse, LoginInput, RegisterInput, UserResponse } from './auth.js';
import { BackendError, backendRequest } from './rest.js';

type GraphQLContext = {
  authorization?: string;
};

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

    type Query {
      health: String!
      me: User
    }

    type Mutation {
      register(input: RegisterInput!): User!
      login(input: LoginInput!): AuthPayload!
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

const server = createServer(yoga);
const port = Number(process.env.PORT ?? 4000);
server.on('error', (error) => {
  console.error(`GraphQL BFF failed to start: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, () => {
  console.log(`GraphQL BFF listening on http://localhost:${port}/graphql`);
});
