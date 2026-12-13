import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'src/schema/typeDefs.ts',
  generates: {
    '../../packages/graphql/schema.graphql': {
      plugins: ['schema-ast'],
      config: { includeDirectives: false, commentDescriptions: false },
    },
    'src/schema/generated/resolvers-types.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        strictScalars: true,
        contextType: '../../context.js#GraphQLContext',
        scalars: {
          ID: { input: 'string', output: 'string' },
          DateTime: 'string',
          Decimal: 'string',
          LocalTime: 'string',
          LocalDate: 'string',
        },
      },
    },
  },
};

export default config;
