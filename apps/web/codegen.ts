import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: '../../packages/graphql/schema.graphql',
  documents: ['src/**/*.{ts,tsx}', '!src/gql/**'],
  ignoreNoDocuments: true,
  generates: {
    // All schema enums (e.g. ErrorCode, which no operation selects) for error handling.
    'src/gql/enums.ts': {
      plugins: ['typescript'],
      config: { onlyEnumTypes: true, enumsAsTypes: true, useTypeImports: true },
    },
    'src/gql/': {
      preset: 'client',
      presetConfig: { fragmentMasking: false },
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        strictScalars: true,
        scalars: {
          ID: 'string',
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
