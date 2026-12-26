# MANDAB Pro — implementation status

**Active branch:** `design/mandab-pro-architecture`; `main` is untouched.

## Implemented

- Drizzle database package `@mandab/db`: SQLite default in development, PostgreSQL default in production, explicit production SQLite opt-in, server-side runtime adapters, separate dialect schemas/configurations, and database configuration unit tests. A GitHub Actions workflow is configured to resolve the workspace lockfile and generate SQLite migrations, but the latest GitHub App commits have no associated workflow runs and the committed `pnpm-lock.yaml` still lacks the `@mandab/db` importer. The Drizzle schemas now cover organization, roles/permissions/role assignments, asset categories/assets/event history/custody, inventory categories/items, warehouses/storage locations, batches, balances, movements/lines, reorder rules, and physical stock-audit sessions/count lines/dispositions. Quantity storage uses integer milli-units in both dialects with an exact decimal conversion helper and unit tests. A hospital-level permission lookup helper is exposed by the database adapter. A first dual-dialect inventory-posting service is exposed as `database.inventory.postStockMovement()`: transaction-scoped hospital permission checks, active entity validation, expired-batch issue/transfer rejection, idempotency payload hashing, atomic ledger/balance writes, conditional non-negative debits, SQLite synchronous `IMMEDIATE` transactions, and ordered PostgreSQL row locks. Input validation tests cover routing semantics, duplicate lines, quantity bounds, idempotency-key shape, and unsupported movement types. The service is not yet typechecked or database-integration-tested. Remaining gaps include authenticated identity/profile provisioning, department/location-aware permission enforcement, append-only event protections, and verified service parity; the schemas are not yet production-parity with the legacy PostgreSQL implementation.

- pnpm/Turborepo TypeScript monorepo: Next.js web, Expo mobile, shared config/domain/i18n/UI packages.
- Arabic/English locale primitives and RTL/LTR responsive web and mobile shells.
- Legacy PostgreSQL/Supabase foundation: hospitals, profiles, departments, locations, roles, permissions, user-role assignments, least-privilege grants, Auth profile provisioning, and PostgreSQL-only transactional RPCs. These migrations remain as a reference/legacy implementation while Drizzle parity is developed.
- Asset registry schema, immutable asset identity/QR lookup token, hospital-scoped RLS, and append-only asset events.
- Custody lifecycle: pending handover, recipient acknowledgment, previous custodian preservation, supersession, return, cancellation, current-custodian projection, and append-only events.
- Inventory catalogue: bilingual categories/SKUs, warehouses, hierarchical storage locations, optional batches/expiry, balances, and per-location reorder rules.
- Transactional stock ledger: receipt, issue, transfer, return, and positive adjustment posting through one permission-checked RPC; idempotency, payload mismatch rejection, deterministic row locking, atomic rollback, and non-negative balances.
- Stock physical audit: warehouse/location snapshots, counted quantities, submission gate, accept/investigate/reconcile dispositions, and approved quantity/location reconciliation through normal stock movements.
- CI workflow includes lint, typecheck, unit tests, web and mobile exports, local Supabase reset, and pgTAP.

## Verification evidence for the current working tree

- The Drizzle SQLite in-memory connection test, configuration/quantity-codec tests, and new inventory input-validation tests are committed. The inventory service has not yet been typechecked or database-integration-tested. CI runs #107, #113, and #116 failed. Run #116 was retried after the pnpm/setup-node order correction and still failed. GitHub returned an empty step list and 404 for downloadable job logs, so the failing step and root cause remain unknown. No passing post-fix CI run is recorded. The committed `pnpm-lock.yaml` still lacks the `@mandab/db` importer; lockfile resolution, tests, and schema generation remain unverified.

- Domain tests: 28 passing (identifiers, asset validation, custody validation, inventory validation, audit count validation).
- Domain TypeScript typecheck: passed.
- Supabase migrations: `supabase migration up` applied the inventory ledger and reorder rules migrations to the isolated local database.
- Supabase pgTAP: 131 assertions passing across foundation, asset registry, custody lifecycle, inventory ledger, and stock physical audit.
- Inventory pgTAP covers receipts, issues, transfers, idempotent retries, mismatched key reuse, insufficient-stock rollback, invalid precision/zero quantities, duplicate lines, permission denial, and cross-hospital RLS.

`pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`: passed. Android export is included in the build; iOS export also passed. `supabase db lint --schema public --fail-on error`: no schema errors. `supabase db advisors --type all --level warn`: no issues found.

## Not yet implemented

Custody and inventory client screens/RPC integration, full authentication and invitations, asset physical-count sessions, QR/barcode scanning and label printing, reports/exports, notifications, operational audit dashboards, and production deployment/backup drills.

## Deployment boundary

No production database is configured. PostgreSQL is the production default but requires `DATABASE_URL`; SQLite production requires an explicit dialect selection and durable persistent storage. The legacy Supabase/PostgreSQL migrations remain in the repository and are not yet fully reconciled with the new Drizzle schemas. Do not deploy or run production migrations until schema parity, authorization, backup/restore, and data residency are verified.
