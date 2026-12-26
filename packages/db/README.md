# @mandab/db

Drizzle ORM database package for MANDAB Pro.

## Runtime selection

- Development defaults to SQLite at `./.data/mandab-dev.sqlite`.
- Production defaults to PostgreSQL and requires `DATABASE_URL`.
- Set `DATABASE_DIALECT=sqlite` to explicitly select SQLite in production.
- Set `SQLITE_DATABASE_URL` to override the SQLite file path.

The package exposes `createDatabase()`, which returns a dialect-tagged Drizzle client, `hasHospitalPermission()`, a dialect-backed `inventory.postStockMovement()` service, and a `close()` function. Import it only from server-side code. The inventory service validates the complete movement payload, checks hospital-level `inventory.manage` permission in the write transaction, enforces active locations/items/batches and expiry restrictions, applies idempotency, and atomically updates the ledger and balances. SQLite uses a synchronous `IMMEDIATE` transaction; PostgreSQL uses ordered `FOR UPDATE` row locks. Quantities passed to this service are integer milli-units; convert user-facing decimal strings with `quantityToMilli()`.

## Migrations

Run from this package directory:

- `pnpm db:generate:sqlite`
- `pnpm db:migrate:sqlite`
- `pnpm db:generate:postgres`
- `pnpm db:migrate:postgres`

The SQLite and PostgreSQL schemas are maintained separately because their native identifier and timestamp types differ. Keep their logical table/column contracts aligned and test both migration tracks.

The Drizzle schemas now cover hospitals, profiles, departments, locations, roles, permissions, role assignments, asset categories/assets/event history/custody, inventory categories and items, warehouses and nested storage locations, batches, balances, stock movements and lines, reorder rules, and physical stock-audit sessions/count lines/dispositions. Stock quantities are represented as integer milli-units in both dialects to preserve exact three-decimal arithmetic. The `quantityToMilli` and `milliToQuantity` helpers validate and format this representation. This is still not a complete replacement for the existing PostgreSQL/Supabase schema: authentication/profile provisioning, entity-scoped authorization enforcement, append-only event protections, and transactional custody/audit workflows remain incomplete. The new inventory service has input-validation tests but has not yet passed typecheck or dialect integration/concurrency tests; it is not approved for production use. Do not generate or apply PostgreSQL migrations against an existing MANDAB database until the Drizzle PostgreSQL schema has been reconciled with every existing asset, custody, inventory, audit, permission, index, trigger, and transaction invariant. The PostgreSQL config and runtime adapter are present, but full production schema parity is still a release blocker.

## Production safety

PostgreSQL is the production default. SQLite production deployments require a durable persistent volume, a single-writer deployment topology, and verified backup/restore procedures. Do not place a production SQLite database on an ephemeral container filesystem or shared network filesystem.

The existing Supabase/PostgreSQL migrations contain PostgreSQL-specific RLS policies, functions, and transactional RPCs. Those are not SQLite-compatible. Port each security boundary and stock/custody transaction explicitly before switching an environment to SQLite; do not replace them with client-side writes.
