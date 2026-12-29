# MANDAB Pro

Bilingual enterprise asset, custody, inventory, and accounting operations platform for large organizations, with an initial hospital-oriented product scope.

**Languages:** Arabic (RTL) and English (LTR)  
**Clients:** Current responsive web application; target web and companion iOS/Android clients  
**Identifiers:** QR codes and barcodes for asset and inventory lookup

## Current implementation

The production application currently runs as a single Next.js 15.5 application using React 19 and TypeScript. The existing application includes asset management, custody, inventory, audits, administration, authentication/RBAC, and accounting-related controls.

The current application runtime uses SQLite through Node's built-in node:sqlite API. The PostgreSQL Docker Compose service and db/schema.sql are development assets and are not yet the authoritative application persistence layer. PostgreSQL/Prisma adoption is planned as a separately tested migration; do not assume that setting DATABASE_URL switches the current application to PostgreSQL.

## Current quality gates

The GitHub Actions workflow currently runs:

- Dependency security audit
- ESLint
- TypeScript type checking
- Production build and server startup smoke check
- Security regression tests
- Inventory integrity regression tests
- Accounting integrity regression tests
- Accounting-period schema regression tests
- Strict inventory lot reconciliation report

Run the existing checks locally with the scripts in package.json. The repository is now bootstrapped with pnpm workspaces and Turborepo. The existing Next.js application remains at the repository root; no application or domain packages have been moved yet. `pnpm-lock.yaml` is the authoritative lockfile, and CI uses `pnpm install --frozen-lockfile` plus Turbo root tasks (`pnpm exec turbo run //#lint`, `//#typecheck`, and `//#build`).

## Product scope

- Asset register, acquisition data, lifecycle, and supporting documents
- Custody assignment, handover, acknowledgement, and return
- Supplies catalogue, warehouses, stock movements, lots, and expiry tracking
- Physical inventory and asset audits with reconciliation
- Maintenance, requisitions, purchase orders, and administration
- Accounting books, depreciation configuration/runs, journal entries, and period controls
- Role-based access, audit history, bilingual UI, dashboards, and exports

## Target architecture

The approved migration direction is an incremental pnpm-workspace/Turborepo monorepo:

- apps/web: React + Vite, TanStack Router, TanStack Query
- apps/api: Hono + TypeScript, Zod, OpenAPI
- packages/domain: framework-independent business rules
- packages/contracts: shared validation and API contracts
- packages/sdk: typed TypeScript API client for web and Expo
- packages/db: Prisma + PostgreSQL schema, migrations, and repositories

The current Next.js application remains the production fallback during migration. PostgreSQL will not become authoritative until schema parity, data migration rehearsals, financial and inventory reconciliation, backup/restore, and rollback have all been proven.

See ADR-001: Incremental Monorepo and Runtime Migration in docs/architecture/ADR-001-monorepo-migration.md for decisions, safeguards, and phase gates.

## Security baseline

- Never commit credentials, patient data, staff personal data, or real inventory exports.
- Keep secrets in environment variables and commit sanitized examples only.
- Enforce server-side authorization and record sensitive changes in an audit trail.
- Preserve transaction boundaries and database-level integrity constraints for inventory and accounting.

## License

No license has been selected yet.
