# MANDAB Pro — implementation status

**Active branch:** `design/mandab-pro-architecture`
**Last verified commit:** `bae198a` (foundation milestone; subsequent security hardening is in the working tree until committed)

## Implemented

- pnpm/Turborepo TypeScript monorepo: Next.js web, Expo mobile, shared config/domain/i18n/UI packages.
- Arabic/English locale primitives and RTL/LTR shells.
- Responsive MANDAB Pro web dashboard and mobile dashboard shell.
- Supabase foundation migrations: hospitals, profiles, departments, locations, roles, permissions, user-role assignments, asset categories, assets, append-only asset events.
- Hospital-scoped RLS policies, least-privilege client grants, profile provisioning from Auth, immutable asset identity/QR lookup ID.
- CI for lint, typecheck, tests, web/Android/iOS exports, local Supabase reset, and pgTAP tests.

## Verification evidence

- Unit tests: 17 passing (config, domain, locale, web, mobile).
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: passed.
- Expo Android and iOS bundle exports: passed.
- Web production server smoke test: HTTP response returned the Arabic MANDAB Pro page.
- Supabase pgTAP files are authored and wired into CI; they have **not** been run locally because no isolated local Supabase stack was available for this workspace. Do not describe DB migrations as runtime-verified until `supabase db reset` and `supabase test db` pass.

## Not yet implemented

Custody lifecycle/acknowledgment, item catalogue and stock ledger, transactional stock movements, physical audits/reconciliation, QR/barcode label rendering and scanning, reports/exports, notifications, full authentication screens/invitations, and production deployment/backup drills.
