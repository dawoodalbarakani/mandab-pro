import { describe, expect, it } from 'vitest';
import { classifyStockDiscrepancy, validateStockAuditCount } from './audit';

const valid = {
  lineId: '10000000-0000-4000-8000-000000000001',
  countedQuantity: 4.25,
  observedLocationId: '20000000-0000-4000-8000-000000000001',
  scannedIdentifier: ' GAUZE-001 ',
  notes: ' Shelf count ',
};

describe('stock audit count validation', () => {
  it('normalizes scanned identifiers and notes', () => {
    expect(validateStockAuditCount(valid)).toEqual({
      ...valid,
      scannedIdentifier: 'GAUZE-001',
      notes: 'Shelf count',
    });
  });
  it('allows zero but rejects negative, non-finite, and over-precision counts', () => {
    expect(validateStockAuditCount({ ...valid, countedQuantity: 0 }).countedQuantity).toBe(0);
    expect(() => validateStockAuditCount({ ...valid, countedQuantity: -1 })).toThrow(
      'non-negative',
    );
    expect(() => validateStockAuditCount({ ...valid, countedQuantity: 1.0001 })).toThrow(
      'precision',
    );
    expect(() => validateStockAuditCount({ ...valid, countedQuantity: Number.NaN })).toThrow(
      'finite',
    );
  });
  it('rejects invalid line and observed-location identifiers', () => {
    expect(() => validateStockAuditCount({ ...valid, lineId: 'bad' })).toThrow('line');
    expect(() => validateStockAuditCount({ ...valid, observedLocationId: 'bad' })).toThrow(
      'location',
    );
  });
});

describe('stock audit discrepancy classification', () => {
  it('classifies shortage, surplus, and exact count', () => {
    expect(classifyStockDiscrepancy(8, 5)).toBe('shortage');
    expect(classifyStockDiscrepancy(5, 8)).toBe('surplus');
    expect(classifyStockDiscrepancy(5, 5)).toBe('none');
  });
  it('rejects invalid quantities', () => {
    expect(() => classifyStockDiscrepancy(-1, 2)).toThrow('non-negative');
  });
});
