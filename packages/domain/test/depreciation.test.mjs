import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMonthlyDepreciation } from '../dist/depreciation.js';

const base = {
  depreciableBasis: 12000,
  residualValue: 1200,
  openingBookValue: 12000,
  accumulatedDepreciation: 0,
  usefulLifeYears: 9,
  method: 'straight_line',
  scale: 100,
};

test('calculates straight-line depreciation from depreciable basis and useful life', () => {
  const result = calculateMonthlyDepreciation(base);
  assert.deepEqual(result, {
    depreciationAmount: 100,
    closingBookValue: 11900,
    accumulatedDepreciation: 100,
  });
});

test('calculates declining-balance depreciation from opening book value', () => {
  const result = calculateMonthlyDepreciation({
    ...base,
    method: 'declining_balance',
    ratePercent: 24,
  });
  assert.deepEqual(result, {
    depreciationAmount: 240,
    closingBookValue: 11760,
    accumulatedDepreciation: 240,
  });
});

test('caps depreciation at residual value and remaining depreciable basis', () => {
  const result = calculateMonthlyDepreciation({
    ...base,
    openingBookValue: 1250,
    accumulatedDepreciation: 10750,
    method: 'declining_balance',
    ratePercent: 1200,
  });
  assert.deepEqual(result, {
    depreciationAmount: 50,
    closingBookValue: 1200,
    accumulatedDepreciation: 10800,
  });
});

test('returns zero when no depreciable amount remains', () => {
  const result = calculateMonthlyDepreciation({
    ...base,
    openingBookValue: 1200,
    accumulatedDepreciation: 10800,
  });
  assert.deepEqual(result, {
    depreciationAmount: 0,
    closingBookValue: 1200,
    accumulatedDepreciation: 10800,
  });
});

test('rejects invalid numeric inputs and unsupported methods', () => {
  assert.throws(() => calculateMonthlyDepreciation({ ...base, depreciableBasis: NaN }), /Invalid depreciation inputs/);
  assert.throws(() => calculateMonthlyDepreciation({ ...base, method: 'units_of_production' }), /Unsupported depreciation method/);
});
