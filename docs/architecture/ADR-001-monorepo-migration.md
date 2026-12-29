# ADR-001: Incremental Monorepo and Runtime Migration

- **Status:** Accepted as the migration direction; implementation is incremental.
- **Date:** 2026-12-29
- **Baseline:** main at 911ce703151c09c774afd6e5b0e58ece75b2799d

## Context

The production application is currently a single Next.js application at the repository root. The root package uses Next.js 15.5.31, React 19, and TypeScript 5.8. Its package scripts and CI use npm and package-lock.json.

The current runtime persistence implementation is SQLite through Node's node:sqlite API. The data-access module is lib/sqlite.ts; authentication code also imports DatabaseSync directly. API route handlers depend directly on Next.js request/response types and the SQLite module. In particular, app/api/actions/route.ts is a large command-dispatch route, so it cannot be moved to Hono by changing its imports alone.

The repository also contains a PostgreSQL 16 Docker Compose service, a PostgreSQL db/schema.sql, and a DATABASE_URL example. These are not evidence of a PostgreSQL-backed application runtime: current application code still uses SQLite. The SQL schema must be reconciled with the complete live SQLite schema and domain types before Prisma becomes authoritative.

The current CI workflow is npm-based and protects lint, type checking, production build, production-server startup, security regressions, inventory integrity, accounting integrity, accounting-period schema, and lot reconciliation.

## Decision

Adopt a pnpm-workspace/Turborepo monorepo, migrated through a strangler pattern. Keep the current Next.js application deployable throughout the transition. Do not change production traffic or production database configuration as part of workspace bootstrapping.

Target logical packages:

- apps/web: React + Vite web client, TanStack Router, and TanStack Query.
- apps/api: Hono API, TypeScript, Zod validation, and OpenAPI contract generation.
- packages/domain: framework-independent domain types and business rules.
- packages/contracts: request/response schemas and shared API contracts.
- packages/sdk: typed TypeScript client generated or derived from the OpenAPI contract, usable by web and Expo clients.
- packages/db: Prisma schema, generated client boundary, repositories, and PostgreSQL migrations.

The existing Next.js application remains the legacy production client/API until replacement routes and screens are proven. Its final move or removal is a separate cutover decision, not a prerequisite for the first workspace changes.

## Data and accounting safeguards

1. Inventory the complete SQLite schema, all SQL statements, auth/session behavior, and all data-writing transactions before designing Prisma models.
2. Reconcile every existing entity, enum, unique constraint, foreign key, check constraint, index, and lifecycle rule. The existing PostgreSQL SQL file is a reference, not a complete migration specification.
3. Represent monetary values with PostgreSQL NUMERIC and Prisma Decimal; never use JavaScript floating-point arithmetic for accounting amounts or depreciation calculations.
4. Preserve transaction boundaries, inventory movement invariants, lot/warehouse reconciliation, accounting-period locks, journal balance, audit history, and idempotency behavior.
5. Build repeatable SQLite export/import tooling and validate row counts, stable identifiers, referential integrity, inventory balances, lot totals, and accounting control totals on sanitized fixtures before any production migration.
6. Production cutover requires a verified backup and restore rehearsal, a write-freeze/cutover procedure, reconciliation evidence, and a tested rollback path. Do not introduce uncoordinated dual writes.

## Migration sequence and gates

### Phase 0 — Architecture baseline

- Correct repository documentation to reflect the actual running application.
- Record the current architecture, runtime dependencies, data ownership, and migration constraints.
- No runtime, database, or deployment behavior changes.

### Phase 1 — Workspace foundation

- Add pnpm workspace and Turborepo configuration with a reproducible lockfile.
- Keep the root Next.js app and its current production commands working.
- Move CI to pnpm only after the lockfile and all existing checks are reproducible.
- Add the smallest shared package boundary only when it can be consumed and tested by the existing app.

### Phase 1 implementation status

The initial workspace bootstrap is implemented on a feature branch and is awaiting CI/review/deployment gates:

- Pin pnpm 10.34.10 and add a frozen `pnpm-lock.yaml` generated from the existing npm dependency graph.
- Add Turborepo 2.11.18 root-task orchestration without moving the current Next.js app.
- Keep the existing root application scripts and regression commands intact.
- Convert CI installation, audit, lint, type-check, build, server smoke, and integrity checks to pnpm.
- Declare the ESLint compatibility package directly because the flat config imports it, and enforce the existing PostCSS security override through `pnpm.overrides`.
- No Vite, Hono, Prisma, PostgreSQL runtime, or placeholder workspace packages are introduced in this foundation increment.

The workspace globs reserve `apps/*` and `packages/*` for later real packages. The root Next.js app remains the only workspace package until an extracted application/package has a real consumer and runnable checks.

### Phase 2 — Domain and API boundary

- Extract framework-independent domain contracts and business rules behind tests.
- Introduce Hono incrementally, beginning with health/read-only endpoints.
- Preserve existing Next.js endpoints until parity tests demonstrate equivalent authentication, authorization, response contracts, and data behavior.

### Phase 3 — PostgreSQL and Prisma

- Complete schema parity and model the full domain in Prisma.
- Add PostgreSQL migrations and repository implementations.
- Test concurrency, transaction rollback, exact decimal behavior, period locks, journal balancing, and stock/lot invariants.
- Run repeatable migration rehearsals using sanitized data; do not point production at the new database yet.

### Phase 4 — Web and SDK

- Build the React/Vite client with TanStack Router and TanStack Query.
- Publish the OpenAPI contract and TypeScript SDK.
- Migrate workflows by bounded domain slices, with API contract and end-to-end regression coverage.
- Keep the legacy client available as a rollback path.

### Phase 5 — Production cutover

- Verify backups and restore.
- Freeze writes, migrate, reconcile, and perform smoke tests.
- Switch production only after explicit cutover approval and successful evidence-based checks.
- Retain a rollback window and retire the legacy runtime only after the new system is stable.

## Definition of done for every implementation phase

- Changes are reviewed in a pull request.
- Existing security, inventory, accounting, and period-control checks pass.
- New behavior has focused tests; type-check, lint, and production build pass.
- The pull request is merged.
- The merged commit is deployed to production and runtime-verified.
- The next phase does not start until the current phase's deployment gate is closed.

## Consequences

This approach takes longer than a one-shot rewrite, but avoids a risky all-at-once replacement of authentication, persistence, accounting, and inventory workflows. It makes schema parity and data reconciliation explicit release gates and preserves the current production application while new components are introduced.
