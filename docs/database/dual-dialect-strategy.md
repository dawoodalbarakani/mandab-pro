# MANDAB Pro — SQLite and PostgreSQL strategy

## Runtime policy

| Environment | Default dialect | Override |
| --- | --- | --- |
| Development and tests | SQLite | `DATABASE_DIALECT=postgresql` with `DATABASE_URL` |
| Production | PostgreSQL | `DATABASE_DIALECT=sqlite` with `SQLITE_DATABASE_URL` |

The web application accesses databases only from server-side code through `@mandab/db`. Mobile clients call the application API; they never receive database credentials or connect directly to PostgreSQL/SQLite. Drizzle ORM is the only database access layer.

## Portability rules

1. Keep separate Drizzle schema files and migration histories for SQLite and PostgreSQL. Native identifiers and timestamp types differ.
2. Use UUID strings in domain contracts. SQLite stores them as TEXT; PostgreSQL uses UUID.
3. SQLite timestamps are integer milliseconds and PostgreSQL timestamps are `timestamptz`. Repositories must normalize both to JavaScript `Date` values.
4. Inventory quantities must not depend on binary floating-point arithmetic. Store integer milli-units (scale 1,000) in both dialects and use the exact decimal codec.
5. Keep tenant identifiers on every tenant-owned row. Enforce tenant consistency with composite foreign keys/unique constraints where possible, and always scope repository queries by the authenticated hospital.
6. Never let clients write stock balances or posted ledger rows. Stock posting is exposed as `database.inventory.postStockMovement()` and remains one server-side transaction with idempotency and non-negative balance enforcement.
7. PostgreSQL row locking uses row-level locks; SQLite requires a serialized write transaction. Implement and test the equivalent invariant per dialect.

## Authorization

The application service/repository layer is the authorization boundary for both engines. Every operation must authenticate the caller, resolve hospital membership, and enforce the required permission and entity scope before reading or writing tenant data. PostgreSQL row-level security may be used as defense in depth, but application authorization must remain complete and must also work on SQLite. Never expose either database driver to browser or mobile clients.

## SQLite deployment constraints

SQLite in production is an explicit opt-in, not the default. It requires a persistent local block volume, one active writer per database file, a documented backup/restore process, and a tested recovery drill. Do not put a SQLite database on ephemeral container storage or a shared network filesystem. Multi-instance/high-availability production deployments should use PostgreSQL.

## Migration and parity status

The Drizzle schemas cover organization, role/permission assignments, assets and event history, custody assignments, inventory catalogue, warehouses/storage locations, batches, balances, stock movements, reorder rules, and physical stock audit. Keep both dialect schemas and their generated migration histories aligned. CI generates and applies migrations against disposable SQLite and PostgreSQL databases.

Authentication/profile provisioning, entity-scoped authorization enforcement, append-only event protections, and transactional custody/audit operations are not yet complete. The first inventory posting service still requires dialect integration, concurrency, idempotency, and rollback tests. Do not migrate an existing production database until the schema and business/security invariants have been reconciled and reviewed.
