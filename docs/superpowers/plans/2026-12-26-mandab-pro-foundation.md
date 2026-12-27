# MANDAB Pro Foundation Implementation Plan

**Goal:** Maintain a TypeScript monorepo with web and mobile clients, shared domain/localization packages, and one Drizzle ORM persistence layer supporting SQLite and PostgreSQL.

**Architecture:** Next.js and Expo are separate clients in one pnpm workspace. The web server accesses data through `@mandab/db`; mobile clients call application APIs. Drizzle ORM owns schema definitions, query execution, and dialect-specific migration histories. SQLite is the development default; PostgreSQL is the production default.

**Tech Stack:** TypeScript, pnpm workspaces, Turborepo, Next.js App Router, Expo / React Native, Drizzle ORM, SQLite, PostgreSQL, Vitest, ESLint, Prettier, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-26-mandab-pro-system-design.md`

## Global Constraints

- Arabic is the default initial locale; English is selectable; Arabic uses RTL and English uses LTR.
- Drizzle ORM is the only database access layer.
- Maintain separate SQLite and PostgreSQL schemas and migration histories with equivalent logical contracts.
- PostgreSQL is the production default; SQLite is the development default and an explicit single-writer production option.
- Database drivers and credentials are server-side only; never ship them to browser or mobile clients.
- Enforce authenticated hospital scope and permissions in server-side services for both dialects.
- Use synthetic data only; do not commit credentials, patient data, staff personal data, or real inventory exports.
- All stock-affecting operations must be transactional; posted movements and audit history are append-only.
- Work on `design/mandab-pro-architecture`; do not modify `main`.

## Completed foundation

- pnpm/Turborepo workspace with Next.js web and Expo mobile applications.
- Shared domain, configuration, localization, and UI packages.
- `@mandab/db` with Drizzle runtime adapters, SQLite and PostgreSQL schemas, and separate migration directories.
- Drizzle migration generation and application in CI against disposable SQLite and PostgreSQL databases.
- Server-side inventory posting service foundation and quantity codec.

## Remaining implementation tasks

1. Complete SQLite and PostgreSQL integration tests for connection lifecycle, schema constraints, migrations, tenant isolation, and transaction rollback.
2. Complete authentication/profile provisioning and hospital membership resolution.
3. Implement department/location-aware authorization; unsupported scopes must fail closed.
4. Implement custody state transitions and append-only event protections in server-side Drizzle transactions.
5. Complete inventory transaction concurrency, idempotency, and rollback tests on both engines.
6. Implement physical audit reconciliation and client workflows.
7. Verify backup/restore, deployment, and data-residency requirements before production.

## Migration commands

```bash
pnpm db:generate:sqlite
pnpm db:migrate:sqlite
pnpm db:generate:postgres
pnpm db:migrate:postgres
```

The migration-generation workflow commits schema changes to both dialect-specific migration histories on the feature branch. CI verifies generation is up to date and applies both histories to disposable databases.

## Closing verification

- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- [ ] Apply committed SQLite and PostgreSQL migrations from an empty database.
- [ ] Run integration tests for both database engines.
- [ ] Verify no secrets or real hospital/person data are present in tracked files.
- [ ] Verify server-side authorization and cross-hospital denial tests.
- [ ] Perform a separate final self-review and report any remaining limitations.
