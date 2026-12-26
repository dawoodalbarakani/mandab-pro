import { normalizeAssetTag } from './identifiers';
import type { AssetCondition, AssetStatus } from './asset';
export interface CreateAssetInput {
  assetTag: string;
  categoryId: string;
  description: string;
  condition: AssetCondition;
  status: AssetStatus;
  locationId: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
}
const conditions = new Set<AssetCondition>(['new', 'good', 'fair', 'poor', 'unusable']);
const statuses = new Set<AssetStatus>([
  'active',
  'in_storage',
  'under_maintenance',
  'retired',
  'disposed',
]);
export function validateCreateAsset(input: CreateAssetInput): CreateAssetInput {
  const description = input.description.trim();
  if (!input.categoryId.trim()) throw new Error('Category is required');
  if (!input.locationId.trim()) throw new Error('Location is required');
  if (!description || description.length > 500)
    throw new Error('Description must be 1–500 characters');
  if (!conditions.has(input.condition)) throw new Error('Invalid asset condition');
  if (!statuses.has(input.status)) throw new Error('Invalid asset status');
  return { ...input, assetTag: normalizeAssetTag(input.assetTag), description };
}
