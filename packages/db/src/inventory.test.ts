import { describe, expect, it } from 'vitest';
import { normalizeStockMovementInput } from './inventory';

const base = {
  hospitalId: 'hospital-1',
  actorId: 'user-1',
  movementType: 'receipt' as const,
  destinationLocationId: 'location-1',
  idempotencyKey: 'request-0001',
  reason: 'Initial receipt',
  lines: [{ itemId: 'item-1', quantityMilli: 1250 }],
};

describe('normalizeStockMovementInput', () => {
  it('normalizes and sorts line items for stable request fingerprints', () => {
    const result = normalizeStockMovementInput({
      ...base,
      lines: [
        { itemId: 'item-b', quantityMilli: 2000 },
        { itemId: 'item-a', quantityMilli: 1000 },
      ],
    });
    expect(result.lines.map((line) => line.itemId)).toEqual(['item-a', 'item-b']);
    expect(result.reason).toBe('Initial receipt');
    expect(result.sourceLocationId).toBeNull();
  });

  it('rejects duplicate item and batch pairs', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        lines: [
          { itemId: 'item-1', quantityMilli: 1000 },
          { itemId: 'item-1', batchId: null, quantityMilli: 2000 },
        ],
      }),
    ).toThrow('Duplicate item/batch');
  });

  it('rejects non-positive, unsafe, and over-limit quantities', () => {
    for (const quantityMilli of [0, -1, 1.5, Number.MAX_SAFE_INTEGER, 999999999001]) {
      expect(() =>
        normalizeStockMovementInput({
          ...base,
          lines: [{ itemId: 'item-1', quantityMilli }],
        }),
      ).toThrow('Line quantity');
    }
  });

  it('enforces movement source and destination semantics', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'issue',
      }),
    ).toThrow('Invalid source/destination');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'transfer',
        sourceLocationId: 'same',
        destinationLocationId: 'same',
      }),
    ).toThrow('Invalid source/destination');
  });

  it('rejects unsupported movement types at runtime', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'unknown' as never,
      }),
    ).toThrow('Unsupported stock movement type');
  });

  it('rejects malformed line objects and location identifiers', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        lines: [null as never],
      }),
    ).toThrow('Each line requires an item ID');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        destinationLocationId: 42 as never,
      }),
    ).toThrow('location IDs must be strings');
  });

  it('rejects malformed idempotency keys and empty reasons', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        idempotencyKey: 'short',
      }),
    ).toThrow('Invalid idempotency key');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        reason: '   ',
      }),
    ).toThrow('Movement reason');
  });
});
