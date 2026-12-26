# MANDAB Pro row-level security matrix

| Table | Anonymous | Authenticated member | Required permission |
|---|---|---|---|
| hospitals | Deny | Own hospital only | Membership |
| profiles | Deny | Read own profile; update display name and locale only | Self |
| departments, locations | Deny | Hospital-scoped read/manage | `organization.read` / `organization.manage` |
| roles, permissions, role_permissions | Deny | Read reference catalog | Authenticated |
| user_roles | Deny | Own assignments; administrators manage hospital assignments | `users.manage` |
| asset_categories, assets | Deny | Hospital-scoped read/write | `assets.read` / `assets.manage` |
| asset_events | Deny | Hospital-scoped read; append through asset changes | `assets.read` / `assets.manage` |

All hospital-owned records carry `hospital_id`; composite foreign keys prevent cross-hospital references. `private.has_hospital_permission` is a SECURITY DEFINER helper with an empty search path and is not exposed through the public API schema. No service-role credential is shipped to clients. Asset event rows have no direct client write policy; database triggers append them. Asset identity, hospital ownership, creator, creation timestamp, and opaque QR lookup ID are immutable. Profile self-service updates are limited to display name and preferred locale.

Before production, extend `user_roles` scope enforcement from hospital-level grants to department/location scopes and add authenticated cross-hospital fixture tests with multiple seeded auth identities.
