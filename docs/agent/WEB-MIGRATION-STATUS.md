# Web migration status

Branch: `design/mandab-pro-architecture`

## Completed

- Copied the original `origin/main` Next.js UI, API route files, components, lib helpers, and integrity script into `apps/web`.
- Moved legacy domain types, role permissions, and utilities behind `@mandab/domain/legacy`.
- Moved the legacy dictionary behind `@mandab/i18n/legacy`.
- Added SQLite and PostgreSQL Drizzle schema modules for 48 legacy tables.
- Added SQL migrations for both dialects. SQLite migration DDL was applied to an in-memory SQLite database: 48 tables, 21 indexes, zero foreign-key violations.
- Added a dialect-neutral async Drizzle auth/session repository (`@mandab/db/legacy-auth`) for user lookup, session creation/deletion, active-session resolution, and user counts.
- Added a lazy shared Drizzle runtime in `apps/web/lib/database.ts` and migrated login, logout, and `/api/auth/me` to use the async repository and `legacy_users` / `legacy_sessions` tables. Added SQLite repository tests covering user lookup/count, session lifecycle, inactive users, and expiry (including the exact expiry boundary).
- Fixed the database factory close contract and web TypeScript/lint configuration issues exposed by the first real checks.

## Not complete / not deployable yet

- `apps/web/lib/sqlite.ts` still uses `node:sqlite` / `DatabaseSync` for state projection, seeding, business actions, and document persistence.
- Login, logout, and `/api/auth/me` now use the Drizzle repository. Setup, user creation, and protected API actor resolution now use Drizzle; the old auth helper has been removed. The new legacy tables also need an explicit migration and compatible seed/import before these routes can authenticate existing users. The 74 action operations have not been ported to async Drizzle repositories. Existing users still need importing into the prefixed tables. Existing users still need importing into the prefixed tables.
- Legacy table SQL uses the `legacy_` prefix; application repositories still need to map the full public state and all actions to these tables.
- PostgreSQL migration has not been applied to a PostgreSQL server.
- The workspace lockfile now includes the web importer and Drizzle/web dependency graph. A clean frozen install has not been run.
- Database package typecheck passes; its test suite passes (40 passed, 3 skipped). Web typecheck and lint pass. The web package has no test files yet. Production build passes (Next.js compiled, lint/type validation passed, static generation and trace collection completed). Workspace-wide typecheck still fails in the pre-existing mobile app because Expo packages/config are absent from the installed dependency tree. A clean frozen install and PostgreSQL server verification remain outstanding.

Do not deploy this branch until the async repository/action migration and both-dialect verification are complete.
