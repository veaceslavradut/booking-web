import { GraphQLError, GraphQLScalarType, Kind, type ValueNode } from 'graphql';

function stringLiteral(ast: ValueNode, scalar: string): string {
  if (ast.kind !== Kind.STRING) throw new GraphQLError(`${scalar} must be a string`);
  return ast.value;
}

const DECIMAL_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

function parseDecimal(value: unknown): string {
  if (typeof value !== 'string' || !DECIMAL_PATTERN.test(value)) {
    throw new GraphQLError('Decimal must be a non-negative amount like "30" or "30.50"');
  }
  return Number(value).toFixed(2);
}

export const DecimalScalar = new GraphQLScalarType<string, string>({
  name: 'Decimal',
  description: 'Money amount as a string with two fraction digits, e.g. "30.00".',
  serialize(value) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value.toFixed(2);
    if (typeof value === 'string' && DECIMAL_PATTERN.test(value)) return Number(value).toFixed(2);
    throw new GraphQLError('Decimal cannot represent this value');
  },
  parseValue: parseDecimal,
  parseLiteral: (ast) => parseDecimal(stringLiteral(ast, 'Decimal')),
});

const LOCAL_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseLocalTime(value: unknown): string {
  if (typeof value !== 'string' || !LOCAL_TIME_PATTERN.test(value)) {
    throw new GraphQLError('LocalTime must use 24-hour "HH:mm" format');
  }
  return value;
}

export const LocalTimeScalar = new GraphQLScalarType<string, string>({
  name: 'LocalTime',
  description: 'Wall-clock time in 24-hour "HH:mm" format.',
  serialize(value) {
    if (typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value)) return value.slice(0, 5);
    throw new GraphQLError('LocalTime cannot represent this value');
  },
  parseValue: parseLocalTime,
  parseLiteral: (ast) => parseLocalTime(stringLiteral(ast, 'LocalTime')),
});

const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function parseDateTime(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !DATE_TIME_PATTERN.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new GraphQLError('DateTime must be an ISO-8601 string');
  }
  return value;
}

export const DateTimeScalar = new GraphQLScalarType<string, string>({
  name: 'DateTime',
  description: 'ISO-8601 instant in UTC.',
  serialize: parseDateTime,
  parseValue: parseDateTime,
  parseLiteral: (ast) => parseDateTime(stringLiteral(ast, 'DateTime')),
});

const LOCAL_DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function parseLocalDate(value: unknown): string {
  if (typeof value !== 'string' || !LOCAL_DATE_PATTERN.test(value)) {
    throw new GraphQLError('LocalDate must use "YYYY-MM-DD" format');
  }
  // Rejects dates such as 2026-02-30, which Date would roll over into March.
  if (new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new GraphQLError('LocalDate must be a real calendar date');
  }
  return value;
}

export const LocalDateScalar = new GraphQLScalarType<string, string>({
  name: 'LocalDate',
  description: 'Calendar date without a time zone, "YYYY-MM-DD".',
  serialize: parseLocalDate,
  parseValue: parseLocalDate,
  parseLiteral: (ast) => parseLocalDate(stringLiteral(ast, 'LocalDate')),
});
