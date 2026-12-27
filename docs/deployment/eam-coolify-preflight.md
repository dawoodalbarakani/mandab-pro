# MANDAB Pro — Coolify deployment preflight

**Requested application domain:** `eam.momken.com`  
**Repository:** `dawoodalbarakani/mandab-pro`  
**Development branch:** `design/mandab-pro-architecture`

## Read-only inspection

Checked on the authorized Development device on 2026-12-26:

- Coolify CLI: `1.12.0`
- Configured local Coolify context: `http://localhost:8000`
- Coolify server: `4.7.13`
- Connection: successful
- Authentication: valid
- No existing Coolify project or application named MANDAB Pro was present.
- No listed application used the requested domain `eam.momken.com`.

No project, application, DNS record, environment variable, or deployment was created or modified during this inspection.

## Deployment prerequisites

Before creating or deploying the MANDAB Pro application:

1. Confirm whether `eam.momken.com` is intended for **staging** or **production**.
2. Approve creation of a dedicated Coolify project and application for MANDAB Pro. Do not reuse another product's project or resource.
3. Select the database dialect. PostgreSQL is the production default and requires a dedicated database plus `DATABASE_URL`; SQLite requires an explicitly selected dialect and durable single-writer persistent storage.
4. Confirm the database hosting region and data-residency requirements before provisioning PostgreSQL.
5. Configure the application source as this repository and branch; do not deploy `main` unless separately approved.
6. Keep database credentials and all secrets in Coolify's secret environment settings; never commit them or expose them to browser/mobile builds.
7. Verify DNS, TLS, health checks, build settings, runtime variables, migration readiness, backup/restore, and rollback strategy before the first deployment.

## Deployment approval gate

The first deployment changes a live environment. Do not create the project/application, attach the domain, provision a database, or deploy until the owner confirms:

- target environment (staging or production);
- dedicated Coolify project/application creation;
- source branch;
- use of `eam.momken.com` as the application domain;
- database dialect and provisioning.

The Development device is reserved for Coolify CLI operations and deployment only. Source changes and normal development verification are handled through GitHub and its CI workflows.
