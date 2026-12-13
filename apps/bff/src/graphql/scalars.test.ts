import { Kind } from 'graphql';
import { describe, expect, it } from 'vitest';
import { DateTimeScalar, DecimalScalar, LocalDateScalar, LocalTimeScalar } from './scalars.js';

describe('Decimal scalar', () => {
  it.each([
    [30, '30.00'],
    [15.5, '15.50'],
    ['70', '70.00'],
  ])('serializes %j as %j', (value, expected) => {
    expect(DecimalScalar.serialize(value)).toBe(expected);
  });

  it.each([
    ['30', '30.00'],
    ['30.5', '30.50'],
    ['0.99', '0.99'],
  ])('parses %j as %j', (value, expected) => {
    expect(DecimalScalar.parseValue(value)).toBe(expected);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -5])('refuses to serialize %j', (value) => {
    expect(() => DecimalScalar.serialize(value)).toThrow(/Decimal/);
  });

  it.each(['-1', '1.234', 'abc', '1e3', 30])('rejects %j', (value) => {
    expect(() => DecimalScalar.parseValue(value)).toThrow(/Decimal/);
  });

  it('parses string literals only', () => {
    expect(DecimalScalar.parseLiteral({ kind: Kind.STRING, value: '12.3' })).toBe('12.30');
    expect(() => DecimalScalar.parseLiteral({ kind: Kind.FLOAT, value: '12.3' })).toThrow();
  });
});

describe('LocalTime scalar', () => {
  it('serializes backend times without seconds', () => {
    expect(LocalTimeScalar.serialize('09:00:00')).toBe('09:00');
  });

  it.each(['00:00', '09:30', '23:59'])('accepts %s', (value) => {
    expect(LocalTimeScalar.parseValue(value)).toBe(value);
  });

  it.each(['24:00', '9:30', '09:60', '09:30:00'])('rejects %s', (value) => {
    expect(() => LocalTimeScalar.parseValue(value)).toThrow(/HH:mm/);
  });
});

describe('DateTime scalar', () => {
  it('passes ISO strings through', () => {
    expect(DateTimeScalar.serialize('2026-12-13T14:25:04Z')).toBe('2026-12-13T14:25:04Z');
  });

  it('accepts backend timestamps with fractional seconds', () => {
    expect(DateTimeScalar.serialize('2026-12-13T14:25:04.211876Z')).toBe(
      '2026-12-13T14:25:04.211876Z',
    );
  });

  it.each(['tomorrow', '2026-01-01', 'Dec 13 2026'])('rejects %j', (value) => {
    expect(() => DateTimeScalar.parseValue(value)).toThrow(/ISO-8601/);
  });
});

describe('LocalDate scalar', () => {
  it.each(['2026-12-14', '2028-02-29'])('accepts %s', (value) => {
    expect(LocalDateScalar.parseValue(value)).toBe(value);
  });

  it.each(['2026-2-14', '2026-12-14T00:00', '2026-13-01'])('rejects the format of %s', (value) => {
    expect(() => LocalDateScalar.parseValue(value)).toThrow(/YYYY-MM-DD/);
  });

  it('rejects dates that do not exist', () => {
    expect(() => LocalDateScalar.parseValue('2026-02-30')).toThrow(/real calendar date/);
  });
});
