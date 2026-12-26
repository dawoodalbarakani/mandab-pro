import { isUuid } from './identifiers';

export type CustodyStatus =
  'pending_acknowledgment' | 'active' | 'superseded' | 'returned' | 'cancelled';

export interface CustodyAssignment {
  id: string;
  hospitalId: string;
  assetId: string;
  recipientUserId: string;
  recipientDepartmentId: string | null;
  status: CustodyStatus;
  reason: string;
  issuedBy: string;
  issuedAt: string;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  returnedBy: string | null;
  returnedAt: string | null;
  returnReason: string | null;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustodyHandoverInput {
  hospitalId: string;
  assetId: string;
  recipientUserId: string;
  recipientDepartmentId?: string;
  reason: string;
}

export function validateCustodyHandover(
  input: CreateCustodyHandoverInput,
): CreateCustodyHandoverInput {
  const hospitalId = input.hospitalId.trim();
  const assetId = input.assetId.trim();
  const recipientUserId = input.recipientUserId.trim();
  const recipientDepartmentId = input.recipientDepartmentId?.trim() || undefined;
  if (!isUuid(hospitalId)) throw new Error('Invalid hospital identifier');
  if (!isUuid(assetId)) throw new Error('Invalid asset identifier');
  if (!isUuid(recipientUserId)) throw new Error('A valid recipient user is required');
  if (recipientDepartmentId && !isUuid(recipientDepartmentId)) {
    throw new Error('Invalid recipient department identifier');
  }
  const reason = input.reason.trim();
  if (!reason) throw new Error('A custody handover reason is required');
  if (reason.length > 500)
    throw new Error('Custody handover reason must not exceed 500 characters');
  return { hospitalId, assetId, recipientUserId, recipientDepartmentId, reason };
}

export function canAcknowledgeCustodyHandover(
  status: CustodyStatus,
  assignedUserId: string | null | undefined,
  actorUserId: string | null | undefined,
): boolean {
  return (
    status === 'pending_acknowledgment' && Boolean(actorUserId) && assignedUserId === actorUserId
  );
}
