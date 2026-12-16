import { parse } from 'graphql';
import { describe, expect, it } from 'vitest';
import { describeOperation } from './operation.js';

const describe_ = (source: string, operationName?: string | null) =>
  describeOperation({ document: parse(source), operationName });

describe('describeOperation', () => {
  it('describes an anonymous query by its first root field', () => {
    expect(describe_('{ services { items { id } } me { id } }')).toEqual({
      operationType: 'query',
      rootField: 'services',
    });
  });

  it('describes a named mutation by its root field, not by the client-chosen name', () => {
    expect(describe_('mutation DoTheThing { login(input: {}) { id } }', 'DoTheThing')).toEqual({
      operationType: 'mutation',
      rootField: 'login',
    });
  });

  it('describes subscriptions', () => {
    expect(describe_('subscription { bookingChanged { id } }')).toEqual({
      operationType: 'subscription',
      rootField: 'bookingChanged',
    });
  });

  it('picks the operation selected by operationName in a multi-operation document', () => {
    const source = 'query A { services { items { id } } } mutation B { logout }';

    expect(describe_(source, 'B')).toEqual({ operationType: 'mutation', rootField: 'logout' });
    expect(describe_(source, 'A')).toEqual({ operationType: 'query', rootField: 'services' });
  });

  it('returns unknown for a multi-operation document without an operation name', () => {
    expect(describe_('query A { services { items { id } } } query B { me { id } }')).toEqual({
      operationType: 'unknown',
      rootField: 'unknown',
    });
  });

  it('returns unknown for an operation name that is not in the document', () => {
    expect(describe_('query A { me { id } }', 'Missing')).toEqual({
      operationType: 'unknown',
      rootField: 'unknown',
    });
  });

  it('skips fragments and uses the first field selected at the root', () => {
    expect(describe_('query { ... on Query { me { id } } services { items { id } } }')).toEqual({
      operationType: 'query',
      rootField: 'services',
    });
  });

  it('reports an unknown root field when the root only selects fragments', () => {
    expect(describe_('query { ...Root } fragment Root on Query { me { id } }')).toEqual({
      operationType: 'query',
      rootField: 'unknown',
    });
  });

  it('ignores a null operation name like an absent one', () => {
    expect(describe_('{ me { id } }', null)).toEqual({ operationType: 'query', rootField: 'me' });
  });
});
