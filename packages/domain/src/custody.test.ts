import { describe, expect, it } from 'vitest';
import { canAcknowledgeCustodyHandover, validateCustodyHandover } from './custody';

const valid = {
  hospitalId: '10000000-0000-4000-8000-000000000001',
  assetId: '20000000-0000-4000-8000-000000000001',
  recipientUserId: '30000000-0000-4000-8000-000000000001',
  recipientDepartmentId: '40000000-0000-4000-8000-000000000001',
  reason: 'Transfer to ICU shift lead',
};

describe('custody handover validation', () => {
  it('normalizes whitespace and preserves the optional department', () => {
    expect(validateCustodyHandover({ ...valid, reason: '  Transfer to ICU  ' })).toEqual({
      ...valid,
      reason: 'Transfer to ICU',
    });
  });
  it('trims UUID inputs and treats a blank department as absent', () => {
    const result = validateCustodyHandover({
      ...valid,
      hospitalId: ` ${valid.hospitalId} `,
      assetId: ` ${valid.assetId} `,
      recipientUserId: ` ${valid.recipientUserId} `,
      recipientDepartmentId: '  ',
    });
    expect(result.hospitalId).toBe(valid.hospitalId);
    expect(result.assetId).toBe(valid.assetId);
    expect(result.recipientUserId).toBe(valid.recipientUserId);
    expect(result.recipientDepartmentId).toBeUndefined();
  });
  it('requires a recipient user', () => {
    expect(() => validateCustodyHandover({ ...valid, recipientUserId: '' })).toThrow('recipient');
  });
  it('requires a reason', () => {
    expect(() => validateCustodyHandover({ ...valid, reason: '  ' })).toThrow('reason');
  });
  it('limits the reason to 500 characters', () => {
    expect(() => validateCustodyHandover({ ...valid, reason: 'x'.repeat(501) })).toThrow('500');
  });
  it('rejects malformed identifiers', () => {
    expect(() => validateCustodyHandover({ ...valid, assetId: 'not-a-uuid' })).toThrow('asset');
  });
});

describe('custody acknowledgment authorization', () => {
  it('allows only the assigned recipient to acknowledge a pending handover', () => {
    expect(
      canAcknowledgeCustodyHandover(
        'pending_acknowledgment',
        valid.recipientUserId,
        valid.recipientUserId,
      ),
    ).toBe(true);
    expect(
      canAcknowledgeCustodyHandover(
        'pending_acknowledgment',
        valid.recipientUserId,
        'another-user',
      ),
    ).toBe(false);
    expect(
      canAcknowledgeCustodyHandover('active', valid.recipientUserId, valid.recipientUserId),
    ).toBe(false);
  });
});
