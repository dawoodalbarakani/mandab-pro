# MANDAB Pro Inventory Foundation and Ledger Plan

**Goal:** Establish hospital-scoped inventory catalogues, warehouses, storage locations, batches, reorder rules, and an atomic append-only stock ledger.

**Architecture:** PostgreSQL is the stock system of record. RLS and narrow grants protect catalogues; a single authenticated RPC posts all movements transactionally. TypeScript domain validators provide early feedback but never replace database validation.

## Completed tasks

- [x] TDD: add stock item, movement, and reorder rule validation tests; verify RED before implementation and GREEN after.
- [x] Implement bilingual SKU/item validation, unit normalization, quantity precision, source/destination rules, idempotency key checks, duplicate-line rejection, and reorder thresholds in `packages/domain/src/inventory.ts`.
- [x] Generate migrations using `supabase migration new` for `inventory_ledger` and `inventory_reorder_rules`.
- [x] Add hospital-scoped item categories, SKUs, warehouses, hierarchical storage locations, batches, balances, reorder rules, movement headers, and movement lines.
- [x] Add composite foreign keys, hospital-scoped unique constraints, nullable-batch uniqueness, indexes, RLS, and column-scoped catalogue grants.
- [x] Add `post_stock_movement` RPC with permission checks, payload hashing/idempotency, complete line validation, deterministic balance row locking, atomic receipts/issues/transfers/returns/positive adjustments, and rollback on insufficient stock.
- [x] Verify receipts, issue, transfer, idempotent retry, changed-payload key reuse denial, insufficient-stock rollback, malformed quantities, duplicate lines, permission denial, and cross-hospital RLS using pgTAP.
- [x] Document posting semantics and safe authorization boundaries.

## Verification

- `pnpm --filter @mandab/domain test`: 23 tests passing.
- `pnpm --filter @mandab/domain typecheck`: passed.
- `supabase migration up`: both inventory migrations applied to the isolated local database.
- `supabase test db`: 106 pgTAP assertions passing across foundation, assets, custody, and inventory.
- `supabase db lint --schema public --fail-on error`: no schema errors.
- `supabase db advisors --type all --level warn`: no issues found after separating read and write RLS policies.

## Deliberate limits

- Adjustment is currently a positive correction into a destination; stock write-offs use an issue movement with a reason.
- Batch/expiry is optional per item; no FEFO picking or automated quarantine workflow yet.
- Department/location-scoped permissions remain safe-deny.
- No client UI or hosted Supabase project is included in this database/domain increment.
