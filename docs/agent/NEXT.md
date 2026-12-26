# MANDAB Pro — next tasks

Continue on `design/mandab-pro-architecture`; do not modify `main`.

## Immediate sequence

1. **Authentication and Supabase client foundation:** a safe server-side readiness endpoint and honest unconfigured UI state now exist. Next add the supported Supabase SSR/browser client packages and lockfile through a reproducible GitHub Actions dependency-update workflow; then implement sign-in, secure session lifecycle, active hospital selection, and safe unconfigured-state handling. The readiness endpoint only reports whether URL/key configuration is present; it does not verify connectivity. Do not invent hosted credentials.
2. **Custody client workflows:** searchable assignment list, pending queue, handover form, recipient acknowledgment, return/cancel actions, and mobile handoff. Integrate only through the approved RPCs; render success only after server commit.
3. **Inventory client workflows:** bilingual item/category catalogue, warehouse/location setup, balances, batch details, reorder thresholds, receipt/issue/transfer forms, and movement history. Use `post_stock_movement`; never write balances from a client.
4. **Audit client workflows:** mobile count/scanner view, discrepancy review, disposition approvals, and asset physical-count sessions; stock audit RPCs are implemented and need a client workflow.
5. **QR/barcode:** secure opaque lookup routing, camera scan with manual fallback, label template/print pipeline after printer dimensions and symbology are selected.
6. **Cross-cutting:** private attachments/storage policies, operational notifications, exports, dashboards, and audit search.
7. **Release readiness:** exhaustive RLS allow/deny tests, E2E workflows, accessibility, backup/restore drill, and data-residency decisions.

## Blockers / decisions

- No MANDAB Pro hosted Supabase project has been selected. Do not create paid resources or use unrelated projects.
- The Coolify preflight is recorded in `docs/deployment/eam-coolify-preflight.md`. The authenticated local Coolify instance currently has no dedicated MANDAB Pro project/application and no listed resource on `eam.momken.com`.
- Before first deployment, obtain explicit confirmation of staging vs production, dedicated project/application creation, source branch, and domain attachment. Do not deploy to an unrelated resource.
- Staff directory source and exact approval matrix remain assumptions; keep approval operations permission-gated.
- Label dimensions, printer hardware, and barcode symbology need confirmation before production printing.
- Department/location-scoped authorization remains safe-deny until entity-aware scope predicates are implemented and tested.

## Operating boundary

- Source changes are made through GitHub on this feature branch; `main` remains untouched.
- Use the Development device only for Coolify preflight and approved deployment operations, not for source editing or normal development testing.
- Use GitHub Actions for source-level CI verification.
