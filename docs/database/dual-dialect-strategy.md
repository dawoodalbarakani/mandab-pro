# MANDAB Pro — SQLite and PostgreSQL strategy

## Runtime policy

| Environment | Default dialect | Override |
| --- | --- | --- |
| Development and tests | SQLite | `DATABASE_DIALECT=postgresql` with `DATABASE_URL` |
| Production | PostgreSQL | `DATABASE_DIALECT=sqlite` with `SQLITE_DATABASE_URL` |

The web application accesses databases only from server-side code through `@mandab/db`. Mobile clients call the application API; they never receive database credentials or connect directly to PostgreSQL/SQLite.

## Portability rules

1. Keep separate Drizzle schema files and migration histories for SQLite and PostgreSQL. Native identifiers and timestamp types differ.
2. Use UUID strings in domain contracts. SQLite stores them as TEXT; PostgreSQL uses UUID.
3. SQLite timestamps are integer milliseconds and PostgreSQL timestamps are `timestamptz`. Repositories must normalize both to JavaScript `Date` values.
4. Inventory quantities must not depend on binary floating-point arithmetic. The portable ledger representation should use integer milli-units (scale 1,000) in both dialects, or a rigorously tested decimal codec. PostgreSQL `numeric(14,3)` can remain only if the repository codec and SQLite representation preserve exact three-decimal arithmetic.
5. Keep tenant identifiers on every tenant-owned row. Enforce tenant consistency with composite foreign keys/unique constraints where possible, and always scope repository queries by the authenticated hospital.
6. Never let clients write stock balances or posted ledger rows. Stock posting is exposed as `database.inventory.postStockMovement()` and remains one server-side transaction with idempotency and non-negative balance enforcement. Do not expose it directly to browser/mobile clients.
7. PostgreSQL row locking uses row-level locks; SQLite requires a serialized write transaction (for stock posting use an immediate write transaction). Implement and test the equivalent invariant per dialect rather than assuming SQL syntax is portable.

## Authorization

PostgreSQL RLS in the legacy Supabase migrations is not available in SQLite. Therefore, the application service/repository layer must enforce authentication, hospital membership, and permissions for both engines. PostgreSQL RLS can remain an additional defense, but it must not be the only authorization boundary. Do not expose either database driver to browser or mobile bundles.

## SQLite deployment constraints

SQLite in production is an explicit opt-in, not the default. It requires a persistent local block volume, one active writer per database file, a documented backup/restore process, and a tested recovery drill. Do not put a SQLite database on ephemeral container storage or a shared network filesystem. Multi-instance/high-availability production deployments should use PostgreSQL.

## Migration status

The Drizzle schema now includes hospitals, profiles, departments, locations, assets, custody assignments, inventory categories/items, warehouses/storage locations, batches, balances, movements/lines, reorder rules, and physical audit sessions/count lines/dispositions. Stock quantities are integer milli-units in both dialects and are converted at the boundary using the exact decimal codec. The schema is still not full parity: event history, entity-scoped authorization enforcement, triggers, and transactional custody/audit operations are not yet ported. A first dual-dialect inventory posting service is now wired into `createDatabase()`; it has validation tests only and still requires typecheck, SQLite/PostgreSQL integration tests, and concurrency/idempotency verification. The PostgreSQL schema must not be migrated or used against an existing database until that parity is reviewed.

The PostgreSQL runtime adapter and Drizzle config are present, but the PostgreSQL schema must not be migrated or used against an existing database until full parity is reviewed. SQLite migration generation is wired into branch CI. Production deployment remains blocked until both dialects have equivalent business invariants and automated integration tests.
