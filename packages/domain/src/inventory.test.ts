import { describe, expect, it } from 'vitest';
import { validateCreateStockItem, validateStockMovement } from './inventory';

const item = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  sku: ' med-001 ',
  nameAr: ' شاش طبي ',
  nameEn: ' Medical gauze ',
  unit: ' box ',
  reorderLevel: 10,
};
const line = {
  itemId: '20000000-0000-4000-8000-000000000001',
  quantity: 2.5,
};
const movement = {
  hospitalId: item.hospitalId,
  type: 'receipt' as const,
  destinationLocationId: '30000000-0000-4000-8000-000000000001',
  idempotencyKey: 'receipt-2026-0001',
  reference: 'PO-100',
  reason: 'Initial delivery',
  lines: [line],
};

describe('stock item validation', () => {
  it('normalizes SKU, bilingual names and unit', () => {
    expect(validateCreateStockItem(item)).toEqual({
      ...item,
      sku: 'MED-001',
      nameAr: 'شاش طبي',
      nameEn: 'Medical gauze',
      unit: 'box',
    });
  });
  it('requires both localized names and a valid SKU', () => {
    expect(() => validateCreateStockItem({ ...item, nameAr: ' ' })).toThrow('Arabic');
    expect(() => validateCreateStockItem({ ...item, nameEn: ' ' })).toThrow('English');
    expect(() => validateCreateStockItem({ ...item, sku: 'bad sku' })).toThrow('SKU');
  });
  it('rejects negative reorder levels', () => {
    expect(() => validateCreateStockItem({ ...item, reorderLevel: -1 })).toThrow('reorder');
  });
});

describe('stock movement validation', () => {
  it('accepts a receipt with positive precise quantities', () => {
    expect(validateStockMovement(movement).lines[0]?.quantity).toBe(2.5);
  });
  it('requires a source and destination for a transfer', () => {
    expect(() => validateStockMovement({ ...movement, type: 'transfer' })).toThrow('source');
    expect(() =>
      validateStockMovement({
        ...movement,
        type: 'transfer',
        sourceLocationId: '40000000-0000-4000-8000-000000000001',
        destinationLocationId: '40000000-0000-4000-8000-000000000001',
      }),
    ).toThrow('different');
  });
  it('rejects zero, negative, excessive precision and duplicate item lines', () => {
    expect(() => validateStockMovement({ ...movement, lines: [{ ...line, quantity: 0 }] })).toThrow(
      'positive',
    );
    expect(() =>
      validateStockMovement({ ...movement, lines: [{ ...line, quantity: -1 }] }),
    ).toThrow('positive');
    expect(() =>
      validateStockMovement({ ...movement, lines: [{ ...line, quantity: 1.0001 }] }),
    ).toThrow('precision');
    expect(() => validateStockMovement({ ...movement, lines: [line, line] })).toThrow('duplicate');
  });
  it('requires an idempotency key and a bounded reason', () => {
    expect(() => validateStockMovement({ ...movement, idempotencyKey: ' ' })).toThrow(
      'idempotency',
    );
    expect(() => validateStockMovement({ ...movement, reason: 'x'.repeat(501) })).toThrow('500');
  });
});

describe('stock reorder rule validation', () => {
  it('accepts a target level greater than or equal to the minimum', async () => {
    const { validateReorderRule } = await import('./inventory');
    expect(
      validateReorderRule({
        hospitalId: item.hospitalId,
        itemId: line.itemId,
        storageLocationId: '30000000-0000-4000-8000-000000000001',
        minimumQuantity: 5,
        targetQuantity: 12,
      }).targetQuantity,
    ).toBe(12);
  });
  it('rejects a target below minimum and excess decimal precision', async () => {
    const { validateReorderRule } = await import('./inventory');
    const rule = {
      hospitalId: item.hospitalId,
      itemId: line.itemId,
      storageLocationId: '30000000-0000-4000-8000-000000000001',
      minimumQuantity: 5,
      targetQuantity: 4,
    };
    expect(() => validateReorderRule(rule)).toThrow('target');
    expect(() =>
      validateReorderRule({ ...rule, targetQuantity: 6, minimumQuantity: 1.0001 }),
    ).toThrow('precision');
  });
});
