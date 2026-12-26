# MANDAB Pro — next tasks

Execute in this order on `design/mandab-pro-architecture`:

1. **Custody lifecycle:** pending handover, recipient acknowledgment, return, cancellation, active-custodian projection, and append-only asset events. Acceptance: only one active custodian per asset; unacknowledged handovers do not replace the prior custodian; recipient can acknowledge only their own pending assignment.
2. **Inventory foundation:** bilingual items/SKUs, warehouses/storage locations, batches, balances, movement headers/lines, reorder rules. Acceptance: hospital-scoped uniqueness and foreign keys; no negative stock.
3. **Transactional stock ledger:** atomic receipt/issue/return/transfer/adjustment posting, idempotency key, deterministic row-lock order, rollback on any invalid line, append-only posted movements.
4. **Physical audit:** count sessions, scanned/manual count lines, discrepancies, review/disposition, approved reconciliation via normal stock movements or asset events.
5. **Client workflows:** searchable asset register and custody/inventory/audit screens; mobile scan/manual-entry fallback; no success state before server commit.
6. **Cross-cutting:** private attachment metadata/storage policies, operational audit log, notifications, exports, dashboards.
7. **Release readiness:** exhaustive RLS allow/deny tests, E2E workflows, backup/restore drill, deployment/data-residency decision, accessibility review.

## Blockers / decisions

- No MANDAB Pro hosted Supabase project has been selected. The connected Supabase account currently exposes no MANDAB Pro project; do not create a billable project or use unrelated projects. Local CI is the database verification path until the user selects hosting region and project ownership.
- Staff directory and exact approval matrix remain implementation assumptions from the approved design; use minimal profiles initially and keep approval actions permission-gated.
- Label dimensions, printer hardware, and barcode symbology remain to be confirmed before production printing.
