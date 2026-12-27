# MANDAB Pro Inventory Foundation and Ledger Plan

**Goal:** Maintain hospital-scoped inventory catalogues, warehouses, storage locations, batches, reorder rules, and an atomic append-only stock ledger.

**Architecture:** Drizzle ORM is the sole database access layer. SQLite and PostgreSQL have separate schemas and migration histories. Stock mutations execute only through server-side transaction services; clients never write balances or posted ledger rows.

## Current foundation

- Drizzle schemas cover item categories, stock items, warehouses, nested storage locations, batches, balances, stock movements/lines, and reorder rules in both dialects.
- Quantities use integer milli-units with an exact decimal conversion helper.
- The inventory posting service validates input, checks hospital-level permission in the write transaction, validates active entities and expiry restrictions, fingerprints idempotent requests, writes the ledger and balances atomically, and rejects non-negative balance violations.
- SQLite uses an immediate write transaction; PostgreSQL uses ordered row locks.
- Migration histories are committed independently for SQLite and PostgreSQL and are applied by CI against disposable databases.

## Required verification

1. Add database integration tests for receipts, issues, transfers, returns, and positive adjustments on both engines.
2. Verify idempotent retry returns the original result and changed-payload key reuse is rejected.
3. Verify insufficient-stock and invalid-entity failures roll back every ledger and balance write.
4. Add concurrent issue/transfer tests to prove serialization and non-negative balances.
5. Verify hospital isolation, inactive item/location rejection, expired-batch restrictions, and authorization denial.
6. Verify migration reset from an empty SQLite database and PostgreSQL database.
7. Keep all inventory writes behind the application service; never expose raw database clients to browser/mobile code.

## Deliberate limits

- Adjustment is currently a positive correction into a destination; stock write-offs use an issue movement with a reason.
- Batch/expiry is optional per item; no FEFO picking or automated quarantine workflow yet.
- Department/location-scoped permissions remain safe-deny.
- Inventory client workflows and production approval controls remain incomplete.
