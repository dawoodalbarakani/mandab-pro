# Asset registration workflow

1. An authorized asset manager selects a hospital-owned category and location.
2. The client validates the asset tag, description, condition, and status using `@mandab/domain`.
3. The server inserts the asset under the authenticated user's hospital permission. The database enforces hospital-scoped uniqueness and composite foreign keys.
4. The database creates an append-only `asset_events` row in the same transaction.
5. A QR label contains only the opaque `qr_lookup_id`; it must not encode staff, patient, location, or other sensitive information.
6. Asset updates create a before/after event record. Event history is read-only to clients.

The initial slice does not yet include QR rendering/printing, custody handover, bulk import, or a full approval workflow.
