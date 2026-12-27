# MANDAB Pro

**Hospital asset, custody, and inventory management.** Arabic-first, bilingual (Arabic/English), with web and iOS/Android clients.

## Stack

- Web: Next.js App Router, React, TypeScript
- Mobile: Expo / React Native, TypeScript
- Database: Drizzle ORM with SQLite and PostgreSQL
- Workspace: pnpm, Turborepo, Vitest, ESLint, Prettier

## Database

Drizzle ORM is the only database access layer.

- Development defaults to SQLite at `./.data/mandab-dev.sqlite`.
- Production defaults to PostgreSQL and requires `DATABASE_URL`.
- Set `DATABASE_DIALECT=sqlite` to explicitly select SQLite in production.
- Set `SQLITE_DATABASE_URL` to override the SQLite file path.

Generate and apply migrations independently for each dialect:

```bash
pnpm db:generate:sqlite
pnpm db:migrate:sqlite
pnpm db:generate:postgres
pnpm db:migrate:postgres
```

Keep the SQLite and PostgreSQL Drizzle schemas logically aligned. Do not apply migrations to an existing production database until schema parity, authorization, backup/restore, and data residency are verified.

## Requirements

- Node.js 22+
- pnpm 12.14.0 (`corepack enable`)
- PostgreSQL 16+ when using the PostgreSQL dialect

## Quick start

```bash
pnpm install
cp .env.example .env.local
pnpm dev:web
```

For the mobile shell:

```bash
pnpm dev:mobile
```

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
``

CI provisions PostgreSQL, generates and applies the Drizzle migrations for both SQLite and PostgreSQL, then runs the test suite. A separate workflow commits generated migration-history changes when either schema changes.

## Security

- Database drivers and credentials are server-side only; browser and mobile clients must call application APIs.
- Every hospital-owned query must be scoped to the authenticated hospital.
- Enforce permissions in server-side services for both dialects; do not rely on client-side checks.
- QR labels must contain only opaque lookup identifiers.
- See [database strategy](docs/database/dual-dialect-strategy.md) and [asset registration workflow](docs/workflows/asset-registration.md).

## Repository conventions

Work on `design/mandab-pro-architecture`; do not commit directly to `main`. Keep migrations additive and test-first. Arabic is the default locale and must render RTL; English must render LTR.
