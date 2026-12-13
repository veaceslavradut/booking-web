# @booking-web/graphql

`schema.graphql` is the GraphQL contract between the BFF and its clients. It is **generated**
from `apps/bff/src/schema/typeDefs.ts` by `npm run generate` and checked in CI; edit the BFF
type definitions instead.

Consumers:

- `apps/web` generates typed documents from it (`graphql-codegen` client preset).
- Mock handlers (tests and demo mode) build an executable schema from it.
