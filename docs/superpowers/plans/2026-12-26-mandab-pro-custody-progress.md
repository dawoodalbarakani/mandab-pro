# Custody plan progress

- Active branch: `design/mandab-pro-architecture`
- Shared custody domain contracts and validation tests are present.
- Drizzle SQLite and PostgreSQL schemas include custody assignments, tenant-scoped references, pending/active uniqueness, and asset event records.
- The previous database-specific implementation plan has been superseded by `2026-12-26-mandab-pro-custody.md`, which specifies server-side Drizzle transactions for both dialects.
- Remaining work: implement the custody transaction service, enforce authenticated actor/hospital scope, append events atomically, and add integration/concurrency tests on SQLite and PostgreSQL.
