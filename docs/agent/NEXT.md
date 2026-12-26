# MANDAB Pro — next tasks

Continue on `design/mandab-pro-architecture`; do not modify `main`.

## Immediate sequence

1. **Database and authentication foundation:** `@mandab/db` now provides a Drizzle runtime adapter with SQLite as the development default and PostgreSQL as the production default; production can explicitly select SQLite. The dual-dialect schema now includes organization, roles/permissions/role assignments, asset categories and event history, custody, inventory ledger, reorder rules, and physical stock audit. A GitHub Actions quality workflow is configured to resolve the workspace lockfile and generate SQLite migrations, but this has not yet been verified; the committed `pnpm-lock.yaml` still lacks the `@mandab/db` importer. A first Drizzle inventory-posting service is exposed through `database.inventory.postStockMovement()` for both dialects. It performs hospital-level permission checks inside the write transaction, validates active items/locations/batches, rejects expired issue/transfer lines, fingerprints idempotent requests, and updates the ledger and balances atomically. SQLite uses a synchronous `better-sqlite3` transaction with `IMMEDIATE`; PostgreSQL uses row-level `FOR UPDATE` locks in stable item/batch/location order. Input validation tests are committed, but the service has not passed typecheck or database integration tests. CI runs #107, #113, and #116 failed. Run #116 was retried once after correcting the pnpm/setup-node order and still failed; GitHub returned no step summaries or downloadable job logs, so the failing step remains unknown. The bootstrap-order change is retained, but is not a confirmed root-cause fix. Do not treat the service as verified until a diagnostic run exposes the failing step and CI passes. Next verify SQLite/PostgreSQL parity with integration and concurrency tests, then implement custody transitions and audit reconciliation. Then implement entity-scoped permission checks, profile/auth provisioning, append-only event protections, dual-dialect integration tests, and reconcile the PostgreSQL schema before applying production migrations. The database status endpoint reports configuration only, not connectivity or migration readiness.
2. **Custody service and client workflows:** port handover, acknowledgment, supersession, return, cancellation, and append-only event rules into server-side Drizzle transactions for both dialects. Enforce authenticated hospital scope in every repository operation; render success only after commit.
3. **Inventory service and client workflows:** verify the new Drizzle movement-posting service on SQLite and PostgreSQL, add adversarial concurrency/idempotency/rollback tests, then build catalogue, warehouse, batch, and stock-ledger client workflows. Never write balances from a client.
4. **Audit client workflows:** mobile count/scanner view, discrepancy review, disposition approvals, and asset physical-count sessions; stock audit RPCs are implemented and need a client workflow.
5. **QR/barcode:** secure opaque lookup routing, camera scan with manual fallback, label template/print pipeline after printer dimensions and symbology are selected.
6. **Cross-cutting:** private attachments/storage policies, operational notifications, exports, dashboards, and audit search.
7. **Release readiness:** exhaustive RLS allow/deny tests, E2E workflows, accessibility, backup/restore drill, and data-residency decisions.

## Blockers / decisions

- No production PostgreSQL database has been selected or configured. PostgreSQL remains the production default and requires `DATABASE_URL`; do not create paid resources or reuse unrelated databases. Production SQLite is an explicit opt-in and requires durable single-writer storage.
- The Coolify preflight is recorded in `docs/deployment/eam-coolify-preflight.md`. The authenticated local Coolify instance currently has no dedicated MANDAB Pro project/application and no listed resource on `eam.momken.com`.
- Before first deployment, obtain explicit confirmation of staging vs production, dedicated project/application creation, source branch, and domain attachment. Do not deploy to an unrelated resource.
- Staff directory source and exact approval matrix remain assumptions; keep approval operations permission-gated.
- Label dimensions, printer hardware, and barcode symbology need confirmation before production printing.
- Department/location-scoped authorization remains safe-deny until entity-aware scope predicates are implemented and tested.

## Operating boundary

- Source changes are made through GitHub on this feature branch; `main` remains untouched.
- Use the Development device only for Coolify preflight and approved deployment operations, not for source editing or normal development testing.
- Use GitHub Actions for source-level CI verification.
