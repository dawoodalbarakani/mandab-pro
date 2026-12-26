# MANDAB Pro row-level security matrix

| Table                                | Anonymous | Authenticated member                                                      | Required permission                         |
| ------------------------------------ | --------- | ------------------------------------------------------------------------- | ------------------------------------------- |
| hospitals                            | Deny      | Own hospital only                                                         | Membership                                  |
| profiles                             | Deny      | Read own profile; update display name and locale only                     | Self                                        |
| departments, locations               | Deny      | Hospital-scoped read/manage                                               | `organization.read` / `organization.manage` |
| roles, permissions, role_permissions | Deny      | Read reference catalog                                                    | Authenticated                               |
| user_roles                           | Deny      | Own assignments; administrators manage hospital assignments               | `users.manage`                              |
| asset_categories, assets             | Deny      | Hospital-scoped read/write                                                | `assets.read` / `assets.manage`             |
| asset_events                         | Deny      | Hospital-scoped read; append through asset/custody transactions           | `assets.read` / transaction helper          |
| custody_assignments                  | Deny      | Hospital-scoped read or own recipient assignment; no direct client writes | `custody.read` / recipient identity         |
| item_categories, stock_items          | Deny      | Hospital-scoped read; inventory managers maintain catalogue               | `inventory.read` / `inventory.manage`       |
| warehouses, storage_locations         | Deny      | Hospital-scoped read; inventory managers maintain locations               | `inventory.read` / `inventory.manage`       |
| stock_batches                         | Deny      | Hospital-scoped read; inventory managers create batches                   | `inventory.read` / `inventory.manage`       |
| stock_reorder_rules                   | Deny      | Hospital-scoped read/manage                                                | `inventory.read` / `inventory.manage`       |
| stock_balances                        | Deny      | Hospital-scoped read only; all writes occur inside the stock RPC           | `inventory.read` / transaction helper      |
| stock_movements, stock_movement_lines | Deny      | Hospital-scoped read only; posted history is append-only                   | `inventory.read` / transaction helper      |
| audit_sessions, audit_count_lines, audit_dispositions | Deny | Hospital-scoped read only; all mutations use audit RPCs | `audit.manage` / `audit.reconcile` / `inventory.manage` |

All hospital-owned records carry `hospital_id`; composite foreign keys prevent cross-hospital references. `private.has_hospital_permission` is a SECURITY DEFINER helper with an empty search path and is not exposed through the public API schema. No service-role credential is shipped to clients. Asset event rows have no direct client write policy; database triggers and private transaction helpers append them. Custody assignment rows are SELECT-only to clients; state transitions use narrow RPC functions. Stock balances and posted movement history are SELECT-only to clients; the stock RPC validates and commits all lines and balance changes in one transaction with idempotency and deterministic row locking. Audit tables are read-only to clients; approved reconciliation creates normal stock movements. Asset identity, hospital ownership, creator, creation timestamp, and opaque QR lookup ID are immutable. Profile self-service updates are limited to display name and preferred locale.

Before production, extend `user_roles` scope enforcement from hospital-level grants to department/location scopes and add authenticated cross-hospital fixture tests with multiple seeded auth identities.

Department/location role assignments are stored with scope metadata, but the current permission helper intentionally grants only hospital-wide assignments. Scoped roles receive no broader access until entity-aware department/location predicates are implemented and tested; this is a safe-deny interim behavior.
