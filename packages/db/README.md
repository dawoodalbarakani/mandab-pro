# @mandab/db

Drizzle ORM database package for MANDAB Pro.

## Runtime selection

- Development defaults to SQLite at `./.data/mandab-dev.sqlite`.
- Production defaults to PostgreSQL and requires `DATABASE_URL`.
- Set `DATABASE_DIALECT=sqlite` to explicitly select SQLite in production.
- Set `SQLITE_DATABASE_URL` to override the SQLite file path.

The package exposes `createDatabase()`, which returns a dialect-tagged Drizzle client and a `close()` function. Import it only from server-side code.

## Migrations

Run from this package directory:

- `pnpm db:generate:sqlite`
- `pnpm db:migrate:sqlite`
- `pnpm db:generate:postgres`
- `pnpm db:migrate:postgres`

The SQLite and PostgreSQL schemas are maintained separately because their native identifier and timestamp types differ. Keep their logical table/column contracts aligned and test both migration tracks.

The first schema increment covers hospital, profile, department, location, asset, and custody-assignment foundations. It is not yet a complete replacement for the existing PostgreSQL/Supabase schema. Do not generate or apply PostgreSQL migrations against an existing MANDAB database until the Drizzle PostgreSQL schema has been reconciled with every existing asset, custody, inventory, audit, permission, index, trigger, and transaction invariant. The PostgreSQL config and runtime adapter are present, but full production schema parity is still a release blocker.

## Production safety

PostgreSQL is the production default. SQLite production deployments require a durable persistent volume, a single-writer deployment topology, and verified backup/restore procedures. Do not place a production SQLite database on an ephemeral container filesystem or shared network filesystem.

The existing Supabase/PostgreSQL migrations contain PostgreSQL-specific RLS policies, functions, and transactional RPCs. Those are not SQLite-compatible. Port each security boundary and stock/custody transaction explicitly before switching an environment to SQLite; do not replace them with client-side writes.
