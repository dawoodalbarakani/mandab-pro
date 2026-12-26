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
3. Select and provision the hosted Supabase project and its data-residency region. The repository currently has no linked hosted Supabase project.
4. Configure the application source as this repository and branch; do not deploy `main` unless separately approved.
5. Configure only the required public Supabase URL and anon key as runtime/build configuration. Keep service-role keys and all secrets in Coolify's secret environment settings; never commit them.
6. Verify DNS, TLS, health checks, build settings, runtime variables, and rollback strategy before the first deployment.

## Deployment approval gate

The first deployment changes a live environment. Do not create the project/application, attach the domain, or deploy until the owner confirms:

- target environment (staging or production);
- dedicated Coolify project/application creation;
- source branch;
- use of `eam.momken.com` as the application domain.

The Development device is reserved for Coolify CLI operations and deployment only. Source changes and normal development verification are handled through GitHub and its CI workflows.
