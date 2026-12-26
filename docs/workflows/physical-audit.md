# Stock physical audit workflow

## Lifecycle

1. An authorized auditor opens a session for one warehouse or a specific storage location. The database snapshots every positive stock balance in scope into immutable expected-quantity fields on `audit_count_lines`.
2. The auditor records a non-negative counted quantity, optional scanned identifier, notes, and optional observed location for each snapshot line. Counts can be revised only while the session remains open.
3. Submission is blocked until every expected line has a count. Submitted sessions are read-only to clients.
4. An authorized reviewer chooses one disposition per line:
   - `accept`: accept the count without changing stock;
   - `investigate`: retain the discrepancy for follow-up without changing stock;
   - `reconcile`: require both `audit.reconcile` and `inventory.manage`, then reconcile live balances through the stock ledger.
5. A reconciliation first adjusts the expected location to the counted quantity using an inbound `adjustment` or outbound `issue`, then transfers the counted quantity to the observed location if it differs. Both movements, the disposition, and session completion commit in one transaction.
6. The session becomes `completed` when every line has a disposition. Repeating the same disposition returns the original line result; changing a prior decision is rejected.

## Security and integrity

- All audit tables are hospital-scoped and RLS-protected. Clients have read-only table access; create/count/submit/approve operations use narrow authenticated RPCs.
- `audit.manage` opens sessions, records counts, and submits them. `audit.reconcile` is assigned to hospital administrators and inventory managers; reconciliation also requires `inventory.manage`.
- A count discrepancy never directly mutates stock. Reconciliation uses the same transactional, idempotent stock movement function as ordinary receipts/issues/transfers.
- The reconciliation function locks expected and observed balance rows in the stock ledger's deterministic item/batch/location order before comparing live stock and applying movements.
- Expired batches remain countable but the stock ledger may reject issue/transfer of expired lots. Such lines must be investigated or handled under a separately approved expiry disposition; they cannot bypass ledger rules.

## Current scope

This increment implements stock audits. Asset physical-count sessions, unknown-item intake, count revision history, and a client scanner/review UI remain future work.
