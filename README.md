# MANDAB Pro

Bilingual hospital asset, custody, and inventory management platform for large general hospitals.

**Languages:** Arabic (RTL) and English (LTR)  
**Clients:** Responsive web application and companion iOS/Android app  
**Identifiers:** QR Code and barcode labels with camera-based lookup

## Scope

- Medical and non-medical asset register
- Custody assignment, handover, and return
- Consumables and supplies inventory
- Warehouses, departments, rooms, and locations
- Stock receipts, issues, transfers, and adjustments
- Physical inventory and asset audits
- Search, dashboards, role-based access, and audit history

## Project status

This repository is initialized with the product brief and requirements. Application implementation, database migrations, automated tests, and deployment configuration have not yet been added.

## Requirements

See [docs/requirements.md](docs/requirements.md) for the initial product requirements and delivery phases.

## Security baseline

- Keep the repository private while implementation is in progress.
- Never commit credentials, patient data, staff personal data, or real hospital inventory exports.
- Use environment variables for secrets and provide sanitized example configuration only.
- Enforce role-based access and record important changes in an immutable audit trail before production use.

## License

No license has been selected yet.