export type InventoryMovementType = 'receipt' | 'issue' | 'transfer' | 'adjustment' | 'return';
export interface StockItem {
  id: string;
  hospitalId: string;
  sku: string;
  name: string;
  unit: string;
  reorderLevel: number;
  isActive: boolean;
}
export interface StockBalance {
  itemId: string;
  locationId: string;
  quantity: number;
}
