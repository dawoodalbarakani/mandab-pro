# MANDAB Pro — implementation status

**Active branch:** `design/mandab-pro-architecture`
**Latest implementation commit:** `9c3eedd` (custody lifecycle and transactional inventory ledger), pushed to the feature branch.
**Working tree:** clean after the implementation push; `main` is untouched.

## Implemented

- pnpm/Turborepo TypeScript monorepo: Next.js web, Expo mobile, shared config/domain/i18n/UI packages.
- Arabic/English locale primitives and RTL/LTR responsive web and mobile shells.
- Supabase foundation: hospitals, profiles, departments, locations, roles, permissions, user-role assignments, least-privilege grants, and Auth profile provisioning.
- Asset registry schema, immutable asset identity/QR lookup token, hospital-scoped RLS, and append-only asset events.
- Custody lifecycle: pending handover, recipient acknowledgment, previous custodian preservation, supersession, return, cancellation, current-custodian projection, and append-only events.
- Inventory catalogue: bilingual categories/SKUs, warehouses, hierarchical storage locations, optional batches/expiry, balances, and per-location reorder rules.
- Transactional stock ledger: receipt, issue, transfer, return, and positive adjustment posting through one permission-checked RPC; idempotency, payload mismatch rejection, deterministic row locking, atomic rollback, and non-negative balances.
- CI workflow includes lint, typecheck, unit tests, web and mobile exports, local Supabase reset, and pgTAP.

## Verification evidence for the current working tree

- Domain tests: 23 passing (identifiers, asset validation, custody validation, inventory validation).
- Domain TypeScript typecheck: passed.
- Supabase migrations: `supabase migration up` applied the inventory ledger and reorder rules migrations to the isolated local database.
- Supabase pgTAP: 106 assertions passing across foundation, asset registry, custody lifecycle, and inventory ledger.
- Inventory pgTAP covers receipts, issues, transfers, idempotent retries, mismatched key reuse, insufficient-stock rollback, invalid precision/zero quantities, duplicate lines, permission denial, and cross-hospital RLS.

`pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`: passed. Android export is included in the build; iOS export also passed. `supabase db lint --schema public --fail-on error`: no schema errors. `supabase db advisors --type all --level warn`: no issues found.

## Not yet implemented

Custody and inventory client screens/RPC integration, full authentication and invitations, physical audit sessions/reconciliation, QR/barcode scanning and label printing, reports/exports, notifications, operational audit dashboards, and production deployment/backup drills.

## Deployment boundary

No MANDAB Pro hosted Supabase project is selected or linked. Do not create a billable project or mutate another project. Current database verification is local only.
