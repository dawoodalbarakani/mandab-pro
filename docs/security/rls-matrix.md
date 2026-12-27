# MANDAB Pro authorization matrix

The application service/repository layer enforces authorization for both SQLite and PostgreSQL. The matrix below defines the minimum service-level policy; database constraints provide tenant-integrity defense in depth.

| Resource | Unauthenticated | Authenticated member | Required permission |
| --- | --- | --- | --- |
| hospitals | Deny | Own hospital only | Membership |
| profiles | Deny | Read own profile; limited self-service updates | Self |
| departments, locations | Deny | Hospital-scoped read/manage | `organization.read` / `organization.manage` |
| roles, permissions, role_permissions | Deny | Read reference catalog | Authenticated |
| user_roles | Deny | Own assignments; administrators manage hospital assignments | `users.manage` |
| asset_categories, assets | Deny | Hospital-scoped read/write | `assets.read` / `assets.manage` |
| asset_events | Deny | Hospital-scoped read; append through server transactions | `assets.read` / transaction service |
| custody_assignments | Deny | Hospital-scoped read; state transitions through server transactions | `custody.read` / transaction service |
| item_categories, stock_items | Deny | Hospital-scoped read; inventory managers maintain catalogue | `inventory.read` / `inventory.manage` |
| warehouses, storage_locations | Deny | Hospital-scoped read; inventory managers maintain locations | `inventory.read` / `inventory.manage` |
| stock_batches | Deny | Hospital-scoped read; inventory managers create batches | `inventory.read` / `inventory.manage` |
| stock_reorder_rules | Deny | Hospital-scoped read/manage | `inventory.read` / `inventory.manage` |
| stock_balances | Deny | Hospital-scoped read only; writes inside stock transaction | `inventory.read` / transaction service |
| stock_movements, stock_movement_lines | Deny | Hospital-scoped read only; posted history is append-only | `inventory.read` / transaction service |
| audit_sessions, audit_count_lines, audit_dispositions | Deny | Hospital-scoped read; mutations through audit transactions | `audit.manage` / `audit.reconcile` / `inventory.manage` |

## Mandatory enforcement

- Resolve the authenticated user on the server; never trust a user or hospital ID supplied by a client as proof of identity or membership.
- Scope every tenant-owned query and mutation by the authenticated hospital.
- Check the required permission and entity scope in the same transaction as sensitive writes.
- Keep asset events, custody transitions, stock movements, balances, and audit reconciliation behind narrow server-side transaction services.
- Use composite foreign keys and unique constraints to prevent cross-hospital references.
- Deny by default when membership, scope, or permission cannot be established.
- Never ship database credentials or database drivers to browser/mobile bundles.

Department/location assignments are represented in the schema, but the current permission helper grants only hospital-wide assignments. Scoped roles must remain denied until entity-aware department/location predicates are implemented and tested.
