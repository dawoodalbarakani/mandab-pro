import { describe, expect, it } from 'vitest';
import {
  assertPositiveMilliQuantity,
  milliToQuantity,
  quantityToMilli,
} from './quantity';

describe('portable stock quantity codec', () => {
  it.each([
    ['0', 0],
    ['1', 1000],
    ['0.1', 100],
    ['0.01', 10],
    ['0.001', 1],
    ['12.345', 12345],
    ['999999999', 999999999000],
    ['999999999.000', 999999999000],
  ])('converts %s to integer milli-units', (input, expected) => {
    expect(quantityToMilli(input)).toBe(expected);
  });

  it.each(['', '-1', '+1', '01', '1.0000', '1e3', '1000000000', '1.2.3'])(
    'rejects invalid quantity %s',
    (input) => {
      expect(() => quantityToMilli(input)).toThrow(RangeError);
    },
  );

  it.each([
    [0, '0'],
    [1, '0.001'],
    [10, '0.01'],
    [100, '0.1'],
    [1200, '1.2'],
    [12345, '12.345'],
    [999999999000, '999999999'],
  ])('formats %i milli-units as %s', (input, expected) => {
    expect(milliToQuantity(input)).toBe(expected);
  });

  it('rejects non-integer and negative milli values', () => {
    expect(() => milliToQuantity(1.5)).toThrow(RangeError);
    expect(() => milliToQuantity(-1)).toThrow(RangeError);
    expect(() => assertPositiveMilliQuantity(0)).toThrow(RangeError);
    expect(assertPositiveMilliQuantity(1)).toBe(1);
  });
});
