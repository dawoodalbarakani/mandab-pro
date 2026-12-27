# MANDAB Pro — System Design

**Date:** 2026-12-26  
**Status:** Proposed — awaiting product-owner approval  
**Repository:** `dawoodalbarakani/mandab-pro`  
**Design branch:** `design/mandab-pro-architecture`

## 1. Intent

MANDAB Pro is a bilingual asset, custody, and supplies-inventory platform for a large general hospital. It provides a responsive browser application and companion iOS/Android applications. Its purpose is to establish a reliable, traceable record of hospital-owned assets, who or which department is responsible for them, and the movement and availability of consumable supplies across hospital warehouses and departments.

The initial release is an operational management system. It is not an electronic medical record and does not require patient data.

## 2. Goals

- Maintain a searchable register of medical and non-medical assets.
- Record assignment, handover, acknowledgment, and return of assets with complete history.
- Maintain item catalogues and stock balances across multiple warehouses and storage locations.
- Record receipts, issues, returns, transfers, and controlled adjustments as traceable stock movements.
- Support physical asset and inventory counts using QR/barcode scanning.
- Provide Arabic and English interfaces, including correct RTL/LTR behavior.
- Enforce least-privilege access by role and organizational scope.
- Preserve an auditable history of sensitive and inventory-affecting actions.
- Deliver consistent domain rules across web and mobile clients.

## 3. Non-goals for the first release

- Patient records, clinical workflows, or patient-identifiable information.
- Pharmacy, medication dispensing, or controlled-drug workflows.
- Procurement, supplier tendering, purchase-order approvals, or accounts payable.
- Preventive/corrective maintenance work orders and biomedical repair management.
- Financial depreciation, general ledger, or fixed-asset accounting.
- Fully offline stock transactions. The first release is online-first; offline write synchronization requires a separate conflict and reconciliation design.
- Integrations with hospital ERP, HR, identity provider, or finance systems unless separately specified.

## 4. Constraints and confirmed product decisions

- Product name: **MANDAB Pro**.
- Clients: web plus native iOS and Android applications.
- Deployment architecture: monorepo.
- Web: Next.js with TypeScript.
- Mobile: Expo / React Native with TypeScript.
- Backend: server-side TypeScript services with Drizzle ORM over SQLite and PostgreSQL.
- Localization: Arabic and English; RTL/LTR must be supported at the layout and component levels.
- Identifiers: stable internal identifiers plus QR Code and barcode labels; camera-based lookup from mobile.
- Scope: large general hospital, including departments, buildings, floors, rooms, warehouses, and storage locations.
- Modules: assets, custody, supplies and inventory, physical audit, and administration.
- Repository is private. Secrets, patient data, staff personal data, and real inventory exports must not be committed.

## 5. Approaches considered

### A. Next.js + Expo + Drizzle ORM in a monorepo — selected

Separate web and mobile user experiences share domain types, validation schemas, localization resources, and API/data-access contracts. Drizzle ORM provides the database access layer for SQLite and PostgreSQL; authentication and authorization are enforced by server-side application services.

**Trade-off:** More initial project structure and CI configuration than a single client, but the web can optimize dense administrative tables while mobile can optimize scanning and field workflows.

### B. Expo Universal + shared application API

One Expo application targets web and mobile.

**Trade-off:** Less duplicated client code, but complex hospital administration tables, data-heavy workflows, and browser-specific experiences may be less flexible.

### C. Next.js + PWA

A responsive web application is installable and usable from mobile browsers.

**Trade-off:** Lowest delivery complexity, but does not meet the confirmed requirement for dedicated iOS and Android applications as directly as Expo.

**Decision:** Approach A is approved by the product owner in the conversation and is the basis of this proposed design.

## 6. Proposed system architecture

A TypeScript monorepo will contain:

- `apps/web`: Next.js App Router web application for administration, reporting, and operational workflows.
- `apps/mobile`: Expo / React Native application for mobile workflows, QR/barcode scanning, and field operations.
- `packages/domain`: shared domain types, enums, and business-rule interfaces.
- `packages/validation`: shared input validation schemas.
- `packages/i18n`: Arabic and English translation resources and locale metadata.
- `packages/ui`: only platform-neutral primitives that are genuinely reusable; platform-specific components remain in their respective apps.
- `packages/db/drizzle/{sqlite,postgres}`: version-controlled, dialect-specific Drizzle migrations, indexes, and constraints.
- `docs`: product requirements, architecture decisions, operating procedures, and test/deployment documentation.

### Backend responsibilities

- SQLite is the development default; PostgreSQL is the production default. Both are supported through Drizzle ORM.
- The application authentication layer manages user identity and sessions.
- Server-side service/repository authorization enforces tenant/hospital and role/scope boundaries for both dialects; PostgreSQL row-level security may be added as defense in depth.
- A private storage adapter holds approved asset attachments and generated/imported documents, with authorization enforced by server-side services.
- Drizzle transactions protect multi-row stock movements and custody transitions.
- Server-side service methods own privileged operations; clients never receive database credentials or elevated access.
- Realtime notifications may be used for selected operational updates; correctness must never depend on a realtime event being delivered.

Database credentials and drivers must never be shipped to either client.

## 7. Domain model

The following is the initial logical model. Exact SQL types, constraints, and indexes are implementation decisions within this design.

### Organization and access

- `hospitals`: hospital identity and configuration. The initial deployment may contain one hospital, but records are hospital-scoped to avoid hard-coding a single-site assumption.
- `departments`: hierarchical hospital departments.
- `locations`: building, floor, room, warehouse area, and storage-location hierarchy, with a location type and parent.
- `profiles`: application profile linked to an authenticated user.
- `roles`, `permissions`, `user_roles`: role definitions and assignments.
- `role_scopes` (or equivalent): optional department/warehouse scope restrictions.

Suggested initial roles from the requirements: system administrator, executive read-only, asset manager, warehouse manager, department custodian, biomedical maintenance staff (read/limited scope only in this release), and auditor. Permissions must be action-based, not inferred solely from UI visibility.

### Assets and custody

- `asset_categories`: bilingual category labels and classification.
- `assets`: stable asset ID, human-readable asset tag, category, description, manufacturer, model, serial number, acquisition data, condition, status, current location, and active/inactive state.
- `asset_documents`: private attachment metadata.
- `custody_assignments`: assignment lifecycle, assigned person/department, issuer, receiver, acknowledgment, and timestamps.
- `asset_events`: append-only business history for registration, status/location changes, handover, return, and audit findings.

An asset's current custodian/location is a convenient current-state projection; custody and event records remain the historical source of truth. A handover must not silently overwrite prior custody.

### Supplies and inventory

- `items`: SKU, bilingual name/description, category, unit of measure, barcode, and tracking flags.
- `warehouses` and `storage_locations`: stock-holding locations.
- `stock_balances`: current quantity by item, warehouse/location, and applicable batch.
- `stock_batches`: optional batch/lot number and expiry date for items that require batch/expiry tracking.
- `stock_movements`: immutable movement header with movement type, source/destination, actor, reference, reason, and timestamp.
- `stock_movement_lines`: item, batch, unit, and quantity per movement line.
- `stock_adjustments`: reason and approval metadata for corrections.
- `reorder_rules`: minimum/reorder threshold by item and stock location.

Stock balances are updated transactionally with the corresponding movement records. Negative stock is rejected by default. Any exception policy must be explicit and permission-gated; no silent negative balances.

### Physical audit

- `audit_sessions`: count scope, schedule, status, and responsible users.
- `audit_count_lines`: expected item/asset, scanned identifier, counted quantity/status, observed location, and discrepancy classification.
- `audit_dispositions`: reconciliation decision, approver, reason, and resulting adjustment/event reference.

An audit discrepancy does not directly rewrite stock or asset history. It enters a review/reconciliation workflow; approved adjustments create normal traceable movements or asset events.

### Cross-cutting

- `audit_log`: append-only security/business audit records with actor, action, entity, entity ID, timestamp, and safe before/after metadata where appropriate.
- `notifications`: in-app operational alerts such as low stock, overdue handover, or pending acknowledgment.
- All business tables include hospital scope and standard created/updated metadata where appropriate. Soft deactivation is preferred for reference/catalogue records; transactional history is retained.

## 8. Critical workflows

### 8.1 Asset registration and label

1. Authorized user creates an asset and selects its category and location.
2. Server validates required fields and uniqueness constraints.
3. System assigns an immutable internal ID and a human-readable asset tag.
4. A QR code and/or barcode encodes only a non-sensitive stable lookup identifier or opaque URL token, not staff or asset-sensitive details.
5. User prints a label; scanning opens the record only after authentication and authorization.

### 8.2 Custody handover

1. Authorized user initiates transfer to an employee or department.
2. System validates that the asset is eligible for transfer and that the actor has scope.
3. A pending handover record is created with the prior custody preserved.
4. Recipient acknowledges receipt; the transition is timestamped and attributed.
5. Unacknowledged and overdue transfers remain visible as pending, not silently completed.
6. Return or reassignment creates a new history event.

### 8.3 Stock receipt, issue, and transfer

1. User selects movement type, source/destination, items, quantities, and batches where applicable.
2. Server validates permissions, units, batch/expiry rules, and available quantity.
3. One database transaction writes the movement header/lines and updates affected balances.
4. Any validation or constraint failure rolls back the complete operation.
5. Movement history remains queryable and exportable; corrections use reversal/adjustment records rather than editing posted movements.

### 8.4 Physical count and reconciliation

1. Auditor opens a count session scoped to a warehouse, department, or asset location.
2. Mobile scanner records QR/barcode observations and manual exceptions.
3. System compares expected and observed quantities/status/location.
4. Discrepancies are reviewed and approved by an authorized role.
5. Approved outcomes create traceable stock adjustments or asset events.

## 9. Security, privacy, and auditability

- Enforce authorization in server-side service/repository operations for both dialects; PostgreSQL row-level security may be added as defense in depth. Client-side route guards are supplementary only.
- Deny access by default. Test cross-department and cross-warehouse access boundaries.
- Use least-privilege roles and scoped permissions.
- Validate all inputs on the server; never trust client-calculated stock balances or permission claims.
- Keep storage buckets private and issue short-lived authorized access where needed.
- Never log passwords, tokens, service keys, or unnecessary personal data.
- QR/barcode payloads must not expose sensitive information.
- Record actor, action, timestamp, entity, and reason for custody and stock-affecting operations.
- Posted stock movements and audit history are append-only; privileged correction workflows create compensating records.
- Define backup retention, restore testing, and incident response before production rollout.
- Use synthetic data in development, demos, and automated tests.

## 10. Localization and user experience

- Arabic is the default initial locale; English is selectable at any time.
- Layout direction follows the active locale: Arabic RTL, English LTR.
- Store canonical codes and normalized values; localize display labels, dates, and number formatting.
- Avoid hard-coded directional margins/paddings; use logical start/end layout rules.
- QR/barcode scanning is a mobile-first workflow with manual code entry fallback.
- Web prioritizes dense searchable tables, filters, bulk-safe workflows, and reporting.
- Mobile prioritizes scan, view, acknowledge, issue/receive, and count workflows.
- Accessibility, clear validation messages, and confirmation for irreversible/posted actions are required.

## 11. Reliability and data integrity

- All stock-affecting operations execute atomically in PostgreSQL transactions.
- Unique constraints protect asset tags, SKUs, and external scan identifiers within their intended hospital scope.
- Foreign keys protect relationships; deletion of referenced transactional records is prohibited.
- Quantity precision and unit conversion rules must be explicit and tested.
- Time values are stored consistently (UTC) and presented in the user's configured locale/time zone.
- Online-first mobile behavior must show clear network/error state and must not report a movement as successful until the server confirms commit.
- Backups and a documented restore drill are release requirements.

## 12. Testing strategy

- Unit tests: validation, permission mapping, identifier rules, and domain calculations.
- Database tests: tenant isolation, foreign keys, uniqueness, transaction rollback, stock balance integrity, and append-only history.
- Integration tests: asset registration, custody handover/acknowledgment, stock movement, and audit reconciliation.
- Client tests: Arabic/English switching, RTL/LTR layout behavior, route authorization, and mobile scanning fallback.
- End-to-end acceptance tests: representative workflows for administrator, asset manager, warehouse manager, custodian, and auditor.
- Security tests: unauthorized access, cross-scope reads/writes, privilege escalation attempts, and secret leakage checks.

## 13. Delivery sequence

The implementation plan will be written only after approval of this design. The intended sequence is:

1. Monorepo foundation, local development setup, CI checks, and dual-dialect Drizzle migration baseline.
2. Authentication, profiles, hospital structure, role/permission model, and server-side authorization.
3. Shared localization and application shells for web and mobile.
4. Asset registry, labels, and asset event history.
5. Custody lifecycle and acknowledgments.
6. Item catalogue, warehouses, stock ledger, and transactional balances.
7. Mobile scanning and physical audit/reconciliation.
8. Dashboards, filters, exports, notifications, and operational polish.
9. Security review, backup/restore validation, deployment, and user acceptance testing.

Each behavior is implemented test-first (RED → GREEN → REFACTOR). No production behavior is added without first observing a test fail for the intended reason.

## 14. Acceptance criteria

The first usable release is acceptable when:

- Authorized users can create, search, update, and deactivate assets.
- Every asset and stock item has a stable identifier and printable QR/barcode label.
- Scanning resolves the correct record, subject to authentication and permissions.
- Custody assignment, acknowledgment, return, and history are traceable.
- Receipts, issues, returns, transfers, and adjustments preserve stock ledger history and transactional quantity integrity.
- Physical counts identify missing, misplaced, damaged, and unregistered items and require approval before reconciliation.
- Users cannot perform actions or access records outside their assigned role/scope.
- Arabic and English work correctly on web and mobile with RTL/LTR layouts.
- Automated tests cover authorization boundaries and stock quantity integrity.
- Backup/restore procedures and deployment/security documentation are verified.

## 15. Open decisions / explicit implementation assumptions

These points do not block the proposed architecture, but must be confirmed or treated as clearly documented defaults during implementation:

1. **Hosting region and data residency:** choose a PostgreSQL hosting region only after confirming hospital/legal data-residency requirements and latency; SQLite remains local or single-node.
2. **Identity source:** initial release assumes application-managed authentication with administrator-managed invitations; HR/Active Directory/SSO integration is out of scope until specified.
3. **Staff directory:** initial release assumes a minimal application-managed staff directory sufficient for custody assignment; integration and exact staff fields require hospital approval.
4. **Approval matrix:** the initial roles are suggested by the requirements; exact approval authority for stock adjustments, audit reconciliation, and handover exceptions must be configured and validated with hospital operations.
5. **Offline operation:** first release is online-first and does not queue stock writes offline. This avoids unsafe duplicate/conflicting transactions until offline requirements are explicitly defined.
6. **Label standards:** choose label dimensions, printer models, and barcode symbology after confirming existing hospital hardware. QR plus a common linear barcode is supported conceptually; exact symbology is an implementation choice.
7. **Scale and retention:** expected user count, concurrent users, inventory volume, audit retention, and attachment limits must be measured before production sizing.
8. **Deployment ownership:** production hosting, backups, monitoring, and operational support ownership must be assigned before go-live.

## 16. Design review notes

This design was reviewed against the repository's initial requirements. A separate builder subagent was not available in the current execution environment, so this is a documented self-review rather than an independent builder review. The main risk areas are service-layer authorization scope, transactional stock integrity, custody acknowledgment states, and audit reconciliation; each is explicitly included in the design and must have automated tests in the implementation plan.
