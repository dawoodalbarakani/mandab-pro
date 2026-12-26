import { isUuid } from './identifiers';

export type StockDiscrepancy = 'none' | 'shortage' | 'surplus';

export interface StockAuditCountInput {
  lineId: string;
  countedQuantity: number;
  observedLocationId?: string | null;
  scannedIdentifier?: string;
  notes?: string;
}

function assertCount(value: number): void {
  if (!Number.isFinite(value)) throw new Error('Count quantity must be finite');
  if (value < 0) throw new Error('Count quantity must be non-negative');
  if (value > 999_999_999 || Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-7) {
    throw new Error('Count quantity precision is limited to three decimal places');
  }
}

export function validateStockAuditCount(input: StockAuditCountInput): StockAuditCountInput {
  const lineId = input.lineId.trim();
  if (!isUuid(lineId)) throw new Error('Invalid audit line identifier');
  assertCount(input.countedQuantity);
  const observedLocationId = input.observedLocationId?.trim() || undefined;
  if (observedLocationId && !isUuid(observedLocationId)) {
    throw new Error('Invalid observed location identifier');
  }
  const scannedIdentifier = input.scannedIdentifier?.trim() || undefined;
  if (scannedIdentifier && scannedIdentifier.length > 120) {
    throw new Error('Scanned identifier must not exceed 120 characters');
  }
  const notes = input.notes?.trim() || undefined;
  if (notes && notes.length > 500) throw new Error('Audit notes must not exceed 500 characters');
  return {
    lineId,
    countedQuantity: input.countedQuantity,
    observedLocationId,
    scannedIdentifier,
    notes,
  };
}

export function classifyStockDiscrepancy(
  expectedQuantity: number,
  countedQuantity: number,
): StockDiscrepancy {
  assertCount(expectedQuantity);
  assertCount(countedQuantity);
  if (countedQuantity < expectedQuantity) return 'shortage';
  if (countedQuantity > expectedQuantity) return 'surplus';
  return 'none';
}
