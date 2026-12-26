export type AssetStatus = 'active' | 'in_storage' | 'under_maintenance' | 'retired' | 'disposed';
export type AssetCondition = 'new' | 'good' | 'fair' | 'poor' | 'unusable';
export type CustodyState = 'unassigned' | 'assigned' | 'pending_handover';
export interface Asset {
  id: string;
  hospitalId: string;
  assetTag: string;
  categoryId: string;
  description: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  condition: AssetCondition;
  status: AssetStatus;
  locationId: string;
  createdAt: string;
  currentCustodianUserId?: string | null;
}
