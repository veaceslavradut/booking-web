import { createServer } from 'node:http';
import { createSchema, createYoga } from 'graphql-yoga';

const schema = createSchema({
  typeDefs: /* GraphQL */ `
    type Query {
      health: String!
    }
  `,
  resolvers: {
    Query: {
      health: () => 'ok',
    },
  },
});

const yoga = createYoga({ schema, graphqlEndpoint: '/graphql' });

const server = createServer(yoga);
const port = Number(process.env.PORT ?? 4000);
server.on('error', (error) => {
  console.error(`GraphQL BFF failed to start: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, () => {
  console.log(`GraphQL BFF listening on http://localhost:${port}/graphql`);
});
