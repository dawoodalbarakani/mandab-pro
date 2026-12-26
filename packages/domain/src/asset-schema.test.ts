import { describe, expect, it } from 'vitest';
import { validateCreateAsset } from './asset-schema';
const valid = {
  assetTag: 'EQ-100',
  categoryId: 'equipment',
  description: 'Patient monitor',
  condition: 'good' as const,
  status: 'active' as const,
  locationId: 'icu-store',
};
describe('asset input validation', () => {
  it('normalizes a valid asset tag', () =>
    expect(validateCreateAsset(valid).assetTag).toBe('EQ-100'));
  it('requires a category', () =>
    expect(() => validateCreateAsset({ ...valid, categoryId: '' })).toThrow('Category'));
  it('rejects invalid lifecycle status', () =>
    expect(() => validateCreateAsset({ ...valid, status: 'lost' as never })).toThrow('status'));
  it('rejects duplicate-like malformed tags', () =>
    expect(() => validateCreateAsset({ ...valid, assetTag: 'bad tag' })).toThrow('Asset tag'));
});
