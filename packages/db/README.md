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

## Production safety

PostgreSQL is the production default. SQLite production deployments require a durable persistent volume, a single-writer deployment topology, and verified backup/restore procedures. Do not place a production SQLite database on an ephemeral container filesystem or shared network filesystem.

The existing Supabase/PostgreSQL migrations contain PostgreSQL-specific RLS policies, functions, and transactional RPCs. Those are not SQLite-compatible. Port each security boundary and stock/custody transaction explicitly before switching an environment to SQLite; do not replace them with client-side writes.
