# MANDAB Pro — next tasks

Continue on `design/mandab-pro-architecture`; do not modify `main`.

## Immediate sequence

1. **Dual-dialect database verification:** complete the Drizzle-only database transition. Verify generated and applied SQLite/PostgreSQL migrations, then add database integration tests for both dialects, especially tenant constraints, inventory transaction rollback, idempotency, and concurrency.
2. **Authentication and authorization:** implement server-side identity/profile provisioning, authenticated hospital membership, and department/location-scoped permission checks. Keep scoped grants denied until predicates are tested.
3. **Custody service and client workflows:** implement handover, acknowledgment, supersession, return, cancellation, and append-only event rules in server-side Drizzle transactions for both dialects.
4. **Inventory client workflows:** build catalogue, warehouse, batch, and stock-ledger screens after adversarial transaction tests pass. Never write balances from a client.
5. **Audit client workflows:** mobile count/scanner view, discrepancy review, disposition approvals, and asset physical-count sessions.
6. **QR/barcode:** secure opaque lookup routing, camera scan with manual fallback, and label template/print pipeline after printer dimensions and symbology are selected.
7. **Cross-cutting:** private attachments, notifications, exports, dashboards, and audit search.
8. **Release readiness:** exhaustive authorization allow/deny tests, E2E workflows, accessibility, backup/restore drill, and data-residency decisions.

## Blockers / decisions

- No production PostgreSQL database has been selected or configured. PostgreSQL remains the production default and requires `DATABASE_URL`; production SQLite is an explicit opt-in and requires durable single-writer storage.
- The Coolify preflight is recorded in `docs/deployment/eam-coolify-preflight.md`. The authenticated local Coolify instance currently has no dedicated MANDAB Pro project/application and no listed resource on `eam.momken.com`.
- Before first deployment, obtain explicit confirmation of staging vs production, dedicated project/application creation, source branch, and domain attachment. Do not deploy to an unrelated resource.
- Department/location-scoped authorization remains safe-deny until entity-aware scope predicates are implemented and tested.

## Operating boundary

- Source changes are made through GitHub on this feature branch; `main` remains untouched.
- Use the Development device only for Coolify preflight and approved deployment operations, not for source editing or normal development testing.
- Use GitHub Actions for source-level CI verification.
