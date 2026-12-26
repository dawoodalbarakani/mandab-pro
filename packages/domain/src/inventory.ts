import { isUuid } from './identifiers';

export type InventoryMovementType = 'receipt' | 'issue' | 'transfer' | 'adjustment' | 'return';

export interface StockItem {
  id: string;
  hospitalId: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  unit: string;
  reorderLevel: number;
  isActive: boolean;
}

export interface CreateStockItemInput {
  hospitalId: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  unit: string;
  reorderLevel: number;
}

export interface StockBalance {
  itemId: string;
  locationId: string;
  quantity: number;
}

export interface StockMovementLineInput {
  itemId: string;
  quantity: number;
  batchId?: string;
}

export interface ValidateStockMovementInput {
  hospitalId: string;
  type: InventoryMovementType;
  sourceLocationId?: string;
  destinationLocationId?: string;
  idempotencyKey: string;
  reference?: string;
  reason: string;
  lines: StockMovementLineInput[];
}

const movementTypes = new Set<InventoryMovementType>([
  'receipt',
  'issue',
  'transfer',
  'adjustment',
  'return',
]);

function validateQuantity(value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Movement quantities must be positive finite numbers');
  }
  if (value > 999_999_999 || Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-7) {
    throw new Error('Quantity precision is limited to three decimal places');
  }
}

export function validateCreateStockItem(input: CreateStockItemInput): CreateStockItemInput {
  const hospitalId = input.hospitalId.trim();
  if (!isUuid(hospitalId)) throw new Error('Invalid hospital identifier');
  const sku = input.sku.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._/-]{0,63}$/.test(sku)) {
    throw new Error('SKU must be 1–64 uppercase letters, numbers, or . _ / -');
  }
  const nameAr = input.nameAr.trim();
  const nameEn = input.nameEn.trim();
  if (!nameAr || nameAr.length > 160) throw new Error('Arabic item name must be 1–160 characters');
  if (!nameEn || nameEn.length > 160) throw new Error('English item name must be 1–160 characters');
  const unit = input.unit.trim();
  if (!unit || unit.length > 24) throw new Error('Unit must be 1–24 characters');
  if (!Number.isFinite(input.reorderLevel) || input.reorderLevel < 0) {
    throw new Error('reorder level must be a non-negative finite quantity');
  }
  if (Math.abs(input.reorderLevel * 1000 - Math.round(input.reorderLevel * 1000)) > 1e-7) {
    throw new Error('Reorder level precision is limited to three decimal places');
  }
  return { hospitalId, sku, nameAr, nameEn, unit, reorderLevel: input.reorderLevel };
}

export function validateStockMovement(
  input: ValidateStockMovementInput,
): ValidateStockMovementInput {
  const hospitalId = input.hospitalId.trim();
  if (!isUuid(hospitalId)) throw new Error('Invalid hospital identifier');
  if (!movementTypes.has(input.type)) throw new Error('Invalid stock movement type');
  const sourceLocationId = input.sourceLocationId?.trim() || undefined;
  const destinationLocationId = input.destinationLocationId?.trim() || undefined;
  if (sourceLocationId && !isUuid(sourceLocationId))
    throw new Error('Invalid source location identifier');
  if (destinationLocationId && !isUuid(destinationLocationId))
    throw new Error('Invalid destination location identifier');
  if (input.type === 'receipt' && !destinationLocationId)
    throw new Error('A destination location is required for receipt');
  if (input.type === 'issue' && !sourceLocationId)
    throw new Error('A source location is required for issue');
  if (input.type === 'transfer') {
    if (!sourceLocationId) throw new Error('A source location is required for transfer');
    if (!destinationLocationId) throw new Error('A destination location is required for transfer');
    if (sourceLocationId === destinationLocationId)
      throw new Error('Transfer locations must be different');
  }
  if ((input.type === 'return' || input.type === 'adjustment') && !destinationLocationId) {
    throw new Error(`A destination location is required for ${input.type}`);
  }
  const idempotencyKey = input.idempotencyKey.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$/.test(idempotencyKey)) {
    throw new Error('idempotency key must be 8–120 safe characters');
  }
  const reason = input.reason.trim();
  if (!reason || reason.length > 500) throw new Error('Movement reason must be 1–500 characters');
  const reference = input.reference?.trim() || undefined;
  if (reference && reference.length > 100)
    throw new Error('Movement reference must not exceed 100 characters');
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 100) {
    throw new Error('A stock movement must contain 1–100 lines');
  }
  const seen = new Set<string>();
  const lines = input.lines.map((line) => {
    const itemId = line.itemId.trim();
    if (!isUuid(itemId)) throw new Error('Invalid stock item identifier');
    if (seen.has(itemId)) throw new Error('duplicate stock item lines are not allowed');
    seen.add(itemId);
    validateQuantity(line.quantity);
    if (line.batchId && !isUuid(line.batchId)) throw new Error('Invalid stock batch identifier');
    return { ...line, itemId };
  });
  return {
    hospitalId,
    type: input.type,
    sourceLocationId,
    destinationLocationId,
    idempotencyKey,
    reference,
    reason,
    lines,
  };
}

export interface CreateReorderRuleInput {
  hospitalId: string;
  itemId: string;
  storageLocationId: string;
  minimumQuantity: number;
  targetQuantity: number;
}

export interface ReorderRule extends CreateReorderRuleInput {
  id: string;
  isActive: boolean;
}

export function validateReorderRule(input: CreateReorderRuleInput): CreateReorderRuleInput {
  if (!isUuid(input.hospitalId.trim())) throw new Error('Invalid hospital identifier');
  if (!isUuid(input.itemId.trim())) throw new Error('Invalid stock item identifier');
  if (!isUuid(input.storageLocationId.trim()))
    throw new Error('Invalid storage location identifier');
  for (const quantity of [input.minimumQuantity, input.targetQuantity]) {
    if (!Number.isFinite(quantity) || quantity < 0) {
      throw new Error('Reorder quantities must be non-negative finite numbers');
    }
    if (Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7) {
      throw new Error('Reorder quantity precision is limited to three decimal places');
    }
  }
  if (input.targetQuantity < input.minimumQuantity) {
    throw new Error('Reorder target must be greater than or equal to the minimum');
  }
  return {
    hospitalId: input.hospitalId.trim(),
    itemId: input.itemId.trim(),
    storageLocationId: input.storageLocationId.trim(),
    minimumQuantity: input.minimumQuantity,
    targetQuantity: input.targetQuantity,
  };
}
