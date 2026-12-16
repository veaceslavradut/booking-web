import { context, SpanStatusCode, trace, type Attributes, type Span } from '@opentelemetry/api';
import { GraphQLError, type ExecutionResult } from 'graphql';
import type { Plugin } from 'graphql-yoga';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import { describeOperation, type OperationArgs } from './operation.js';

const tracer = trace.getTracer('booking-bff');
/** Enough to diagnose a failed operation without flooding the span. */
const MAX_RECORDED_ERRORS = 5;
/** The operation name is chosen by the client: keep the attribute short. */
const MAX_OPERATION_NAME_LENGTH = 100;

/**
 * Records one GraphQL error on the span without its message: messages can carry user input
 * (graphql-js quotes the whole invalid variable value, password included) or backend details.
 * Only unexpected exceptions (bugs) are recorded in full, with their stack.
 */
function recordError(span: Span, error: GraphQLError): void {
  const original = error.originalError;
  const attributes: Attributes = {
    'error.type': original?.name ?? error.name,
    ...(error.path ? { 'graphql.error.path': error.path.join('.') } : {}),
  };
  if (original instanceof BookingApiError) {
    attributes['booking_api.status'] = original.status;
    attributes['booking_api.error_kind'] = original.kind;
  }
  span.addEvent('graphql.error', attributes);
  if (original && !(original instanceof GraphQLError) && !(original instanceof BookingApiError)) {
    span.recordException(original);
  }
}

/**
 * Yoga plugin: one span per GraphQL execution ("query services", "mutation login"), and the
 * execution runs inside it, so booking-api calls appear as its children. Also names the HTTP
 * server span after the GraphQL route. Without the OpenTelemetry SDK (tracing off) the API
 * hands out no-op spans, so this costs next to nothing.
 */
export function useGraphqlTracing(graphqlEndpoint = '/graphql'): Plugin {
  return {
    onRequest({ request, url }) {
      if (url.pathname !== graphqlEndpoint) return;
      const server = trace.getActiveSpan();
      server?.updateName(`${request.method} ${graphqlEndpoint}`);
      server?.setAttribute('http.route', graphqlEndpoint);
    },
    onExecute({ args, executeFn, setExecuteFn }) {
      const operation = args as OperationArgs;
      const { operationType, rootField } = describeOperation(operation);
      const name = operation.operationName?.slice(0, MAX_OPERATION_NAME_LENGTH);
      const span = tracer.startSpan(`${operationType} ${rootField}`, {
        attributes: {
          'graphql.operation.type': operationType,
          'graphql.root_field': rootField,
          ...(name ? { 'graphql.operation.name': name } : {}),
        },
      });
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        span.end();
      };
      const active = trace.setSpan(context.active(), span);
      // envelop types the execute function as returning `any`. onExecuteDone only runs when
      // execution resolves; a rejection (e.g. the client went away) ends the span here.
      setExecuteFn((executeArgs): Promise<unknown> =>
        context
          .with(
            active,
            // A synchronous throw becomes a rejection too.
            () =>
              new Promise<unknown>((resolve) => {
                resolve(executeFn(executeArgs));
              }),
          )
          .catch((error: unknown) => {
            span.setStatus({ code: SpanStatusCode.ERROR });
            span.addEvent('graphql.execution_failed', {
              'error.type': error instanceof Error ? error.name : typeof error,
            });
            end();
            throw error;
          }),
      );
      return {
        onExecuteDone({ result }) {
          const errors = Symbol.asyncIterator in result ? [] : (result as ExecutionResult).errors;
          if (errors?.length) {
            span.setStatus({ code: SpanStatusCode.ERROR });
            span.setAttribute('graphql.error.count', errors.length);
            for (const error of errors.slice(0, MAX_RECORDED_ERRORS)) recordError(span, error);
          }
          end();
        },
      };
    },
  };
}
