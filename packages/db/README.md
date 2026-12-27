# @mandab/db

Drizzle ORM database package for MANDAB Pro. It is the sole persistence layer for both supported dialects.

## Runtime selection

- Development defaults to SQLite at `./.data/mandab-dev.sqlite`.
- Production defaults to PostgreSQL and requires `DATABASE_URL`.
- Set `DATABASE_DIALECT=sqlite` to explicitly select SQLite in production.
- Set `SQLITE_DATABASE_URL` to override the SQLite file path.

The package exposes `createDatabase()`, which returns a dialect-tagged Drizzle client, `hasHospitalPermission()`, the dialect-backed `inventory.postStockMovement()` service, and a `close()` function. Import it only from server-side code. The inventory service validates movement payloads, checks hospital-level `inventory.manage` permission in the write transaction, enforces active locations/items/batches and expiry restrictions, applies idempotency, and atomically updates the ledger and balances. SQLite uses a synchronous `IMMEDIATE` transaction; PostgreSQL uses ordered `FOR UPDATE` row locks. Quantities passed to this service are integer milli-units; convert user-facing decimal strings with `quantityToMilli()`.

## Migrations

Run from the repository root:

- `pnpm db:generate:sqlite`
- `pnpm db:migrate:sqlite`
- `pnpm db:generate:postgres`
- `pnpm db:migrate:postgres`

The SQLite and PostgreSQL schemas and migration histories are maintained separately because their native identifier and timestamp types differ. Keep their logical table/column contracts aligned. The Drizzle migration-generation workflow commits schema changes to both dialect-specific migration histories on this feature branch. CI provisions both engines and runs generation and migration application for each.

The Drizzle schemas cover hospitals, profiles, departments, locations, roles, permissions, role assignments, asset categories/assets/event history/custody, inventory categories and items, warehouses and nested storage locations, batches, balances, stock movements and lines, reorder rules, and physical stock-audit sessions/count lines/dispositions. Stock quantities are integer milli-units in both dialects. The exact decimal codec is covered by unit tests.

## Security and production readiness

The service/repository layer must enforce authentication, hospital membership, and permissions for both engines. PostgreSQL row-level security may be added as defense in depth, but it must never be the sole authorization boundary. Database clients and credentials must never be exposed to browser or mobile bundles.

Authentication/profile provisioning, department/location-aware permission enforcement, append-only event protections, and transactional custody/audit workflows remain incomplete. The inventory service still requires dialect integration, concurrency, idempotency, and rollback coverage before production use. Do not apply migrations to an existing production database until schema parity and every business/security invariant have been reviewed.

PostgreSQL is the production default. SQLite production deployments require a durable persistent volume, a single-writer deployment topology, and verified backup/restore procedures. Do not place a production SQLite database on ephemeral container storage or a shared network filesystem.
