# MANDAB Pro Stock Physical Audit Plan

**Goal:** Implement a hospital-scoped stock count workflow that snapshots expected balances and reconciles only through approved, traceable stock movements.

## Current foundation

- Drizzle schemas include hospital-scoped audit sessions, count lines, and dispositions for SQLite and PostgreSQL.
- Count quantities use integer milli-units and shared validation rules.
- Reconciliation must post through the normal inventory transaction service; clients cannot write balances directly.

## Required service and verification work

1. Implement server-side Drizzle transactions to snapshot a warehouse/location, record counts, submit completed sessions, and approve line dispositions.
2. Enforce separate `audit.manage`, `audit.reconcile`, and `inventory.manage` permissions.
3. Reconcile differences and mislocated stock through normal stock movements in the same transaction.
4. Add SQLite and PostgreSQL integration tests for incomplete submission denial, negative count denial, no mutation before approval, role separation, reconciliation, idempotent approval, completion, rollback, and hospital isolation.
5. Verify both committed migration histories apply cleanly from empty databases.

## Limits

The audit schema and domain contracts are present; the complete transactional service, asset counting, unknown-item intake, count revision history, mobile scanner UI, and production deployment remain future work.
