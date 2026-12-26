# MANDAB Pro — Initial Requirements

## Product objective

Provide a bilingual asset, custody, and supplies inventory system for a large general hospital. The system must support a responsive web client and mobile clients for iOS and Android.

## Functional modules

### 1. Asset registry
- Unique asset identifier and printable QR/barcode label
- Asset category, description, manufacturer, model, serial number
- Acquisition details, condition, status, and supporting documents
- Department, building, floor, room, and current custodian
- Scan a label to open the asset record

### 2. Custody
- Assign an asset to an employee or department
- Record handover, receipt, return, and acknowledgment
- Maintain a complete custody history
- Flag overdue or unacknowledged handovers

### 3. Supplies and inventory
- Item catalogue, SKU, unit of measure, and category
- Multiple warehouses and storage locations
- Receipts, issues, returns, transfers, and stock adjustments
- Minimum stock levels and low-stock notifications
- Batch and expiry fields where relevant to stocked supplies

### 4. Physical audit
- Scan QR/barcodes during stocktaking
- Compare counted items with expected location and status
- Record missing, misplaced, damaged, and unregistered items
- Produce reconciliation reports with approval workflow

### 5. Administration
- Arabic and English interface with RTL/LTR layouts
- Role-based permissions
- Departments, locations, warehouses, users, and lookup data
- Search, filters, exports, and operational dashboards
- Audit log for sensitive and inventory-affecting actions

## Suggested roles

- System administrator
- Hospital management / read-only executive
- Asset manager
- Warehouse manager
- Department custodian
- Biomedical maintenance staff
- Auditor

## Non-functional requirements

- Secure authentication and least-privilege authorization
- Server-side validation and transactional stock movements
- Traceable audit events for create/update/transfer/issue/return operations
- Database backups and documented restore procedure
- Responsive UI and accessible camera scanning
- No real patient data is required for this product scope

## Delivery phases

1. Foundation: architecture, authentication, roles, departments, locations, and database.
2. Core inventory: asset registry, QR/barcode generation, custody, and supplies movements.
3. Operations: scanning workflows, physical audit, dashboards, and exports.
4. Hardening: automated tests, security review, backup/restore, deployment, and user acceptance testing.

## Acceptance criteria for the first usable release

- An authorized user can create, search, update, and deactivate an asset.
- Each asset and stock item has a stable unique identifier and printable QR/barcode.
- Scanning a label opens the correct record for an authorized user.
- Custody and stock movements preserve a complete history.
- Users can only perform actions allowed by their assigned role.
- Arabic and English layouts render correctly on desktop and mobile.
- Automated tests cover authorization and stock quantity integrity.
