import { describe, expect, it } from 'vitest';
import { normalizeAssetTag, isUuid } from './identifiers';

describe('domain identifiers', () => {
  it('normalizes asset tags to uppercase trimmed values', () =>
    expect(normalizeAssetTag('  med-001 ')).toBe('MED-001'));
  it('rejects empty and malformed tags', () => {
    expect(() => normalizeAssetTag(' ')).toThrow();
    expect(() => normalizeAssetTag('bad tag!')).toThrow();
  });
  it('recognizes UUIDs', () => {
    expect(isUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isUuid('asset-1')).toBe(false);
  });
});
