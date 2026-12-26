# MANDAB Pro Stock Physical Audit Plan

**Goal:** Implement a hospital-scoped stock count workflow that snapshots expected balances and reconciles only through approved, traceable stock movements.

- [x] TDD: add unit tests for non-negative count validation, three-decimal precision, identifier validation, and discrepancy classification; confirm RED before implementation.
- [x] Add shared domain contracts for audit count input and discrepancy classification.
- [x] Generate `stock_physical_audit` migration with the Supabase CLI.
- [x] Add hospital-scoped audit sessions, count lines, and dispositions with RLS and read-only client grants.
- [x] Add authenticated RPCs to snapshot a warehouse/location, record counts, submit completed sessions, and approve line dispositions.
- [x] Require separate `audit.manage`, `audit.reconcile`, and `inventory.manage` permissions for their respective operations.
- [x] Reconcile differences and mislocated stock through the normal stock movement RPC in the same transaction; preserve idempotency and deterministic row locking.
- [x] Test snapshotting, incomplete submission denial, negative count denial, no mutation before approval, role separation, reconciliation movements, idempotent approval, completion, and hospital RLS.

## Verification

- Domain tests: 28 passing after the audit domain increment.
- Supabase pgTAP: 131 assertions passing across foundation, assets, custody, inventory, and stock audit.
- Migrations applied to the isolated local Postgres stack; no hosted project was linked or modified.

## Limits

Stock counting is implemented. Asset counting, unknown-item intake, count revision history, mobile scanner UI, and production deployment remain future work.
