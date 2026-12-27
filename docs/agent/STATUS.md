# MANDAB Pro — implementation status

**Active branch:** `design/mandab-pro-architecture`; `main` is untouched.

## Implemented

- Drizzle ORM database package `@mandab/db`: SQLite default in development, PostgreSQL default in production, explicit production SQLite opt-in, server-side runtime adapters, separate dialect schemas/configurations, and database configuration tests.
- pnpm/Turborepo TypeScript monorepo: Next.js web, Expo mobile, shared config/domain/i18n/UI packages.
- Arabic/English locale primitives and RTL/LTR responsive web and mobile shells.
- Drizzle schemas for organization, roles/permissions/role assignments, asset categories/assets/event history/custody, inventory categories/items, warehouses/storage locations, batches, balances, movements/lines, reorder rules, and physical stock-audit sessions/count lines/dispositions.
- Exact integer milli-unit quantity representation and conversion helpers.
- Initial dual-dialect inventory posting service with transactional permission checks, active entity validation, expiry restrictions, idempotency payload hashing, atomic ledger/balance writes, conditional non-negative debits, SQLite immediate transactions, and PostgreSQL row locks. Input validation tests exist; full dialect integration/concurrency coverage remains outstanding.
- CI runs lint, typecheck, tests, web/mobile builds, and Drizzle migration generation/application against SQLite and PostgreSQL.

## Verification and remaining gaps

The latest recorded quality workflow passed lint, typecheck, tests, web build, and iOS build. The prior CI database stage used a service that has now been removed; the replacement dual-dialect migration workflow must pass before this database transition is considered verified.

Authentication/profile provisioning, department/location-aware authorization, append-only event protections, and transactional custody/audit workflows remain incomplete. The Drizzle schemas and migrations must be reconciled with the domain invariants before production use.

## Deployment boundary

No production database is configured. PostgreSQL is the production default but requires `DATABASE_URL`; SQLite production requires explicit dialect selection and durable single-writer storage. Do not deploy or run production migrations against existing data until schema parity, authorization, backup/restore, and data residency are verified.
