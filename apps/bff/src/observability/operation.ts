import { getOperationAST, Kind, type DocumentNode } from 'graphql';

/** The part of graphql-js execution arguments we read; envelop types them as `any`. */
export interface OperationArgs {
  document: DocumentNode;
  operationName?: string | null | undefined;
}

export interface OperationInfo {
  /** "query", "mutation", "subscription" or "unknown". */
  operationType: string;
  /** Name of the first root field, e.g. "services"; bounded by the schema once validated. */
  rootField: string;
}

/** Describes an operation by schema-bounded values only (not the client-chosen name). */
export function describeOperation({ document, operationName }: OperationArgs): OperationInfo {
  const operation = getOperationAST(document, operationName);
  if (!operation) return { operationType: 'unknown', rootField: 'unknown' };
  const first = operation.selectionSet.selections.find((node) => node.kind === Kind.FIELD);
  return {
    operationType: operation.operation,
    rootField: first?.kind === Kind.FIELD ? first.name.value : 'unknown',
  };
}
