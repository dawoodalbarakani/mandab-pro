# MANDAB Pro — next tasks

Continue on `design/mandab-pro-architecture`; do not modify `main`.

1. **Custody client workflows:** searchable assignment list, pending queue, handover form, recipient acknowledgment, return/cancel actions, and mobile handoff. Integrate only through the approved RPCs; render success only after server commit.
2. **Inventory client workflows:** bilingual item/category catalogue, warehouse/location setup, balances, batch details, reorder thresholds, receipt/issue/transfer forms, and movement history. Use `post_stock_movement`; never write balances from a client.
3. **Authentication and onboarding:** sign-in, session lifecycle, hospital selection, profile settings, invitation/role assignment UI. Require selected hosted project/redirect domains before production configuration.
4. **Audit client workflows:** mobile count/scanner view, discrepancy review, disposition approvals, and asset physical-count sessions; stock audit RPCs are implemented and need a client workflow.
5. **QR/barcode:** secure opaque lookup routing, camera scan with manual fallback, label template/print pipeline after printer dimensions and symbology are selected.
6. **Cross-cutting:** private attachments/storage policies, operational notifications, exports, dashboards, and audit search.
7. **Release readiness:** exhaustive RLS allow/deny tests, E2E workflows, accessibility, backup/restore drill, deployment and data-residency decisions.

## Blockers / decisions

- No MANDAB Pro hosted Supabase project has been selected. Do not create paid resources or use unrelated projects.
- Staff directory source and exact approval matrix remain assumptions; keep approval operations permission-gated.
- Label dimensions, printer hardware, and barcode symbology need confirmation before production printing.
- Department/location-scoped authorization remains safe-deny until entity-aware scope predicates are implemented and tested.
