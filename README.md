# MANDAB Pro

**Hospital asset, custody, and inventory management.** Arabic-first, bilingual (Arabic/English), with web and iOS/Android clients.

## Foundation status

This repository contains the first implementation milestone: a pnpm monorepo, shared TypeScript domain and localization packages, a responsive Next.js workspace shell, an Expo mobile shell, and Supabase migrations for hospital identity/RLS and the first asset registry slice. Custody workflows, stock transactions, physical audit execution, QR label printing, reporting, notifications, and production deployment remain subsequent milestones.

## Stack

- Web: Next.js App Router, React, TypeScript
- Mobile: Expo / React Native, TypeScript
- Backend: Supabase PostgreSQL, Auth, Storage, RLS
- Workspace: pnpm, Turborepo, Vitest, ESLint, Prettier

## Requirements

- Node.js 22+
- pnpm 12.14.0 (`corepack enable`)
- Docker + Supabase CLI for local database work

## Quick start

```bash
pnpm install
cp .env.example .env.local
pnpm dev:web
```

For the mobile shell:

```bash
pnpm dev:mobile
```

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Supabase local development

```bash
supabase start
supabase db reset
supabase test db
```

The initial seed contains reference roles and permissions only. Do not seed real hospital, employee, patient, asset, or inventory data in development fixtures.

## Security

- Never expose a Supabase service-role key to a browser or mobile client.
- Client configuration accepts only the public URL and anon/publishable key.
- Every hospital-owned record is scoped by `hospital_id` and protected by RLS.
- QR labels must contain only opaque lookup identifiers.
- See [RLS matrix](docs/security/rls-matrix.md) and [asset registration workflow](docs/workflows/asset-registration.md).

## Repository conventions

Work on `design/mandab-pro-architecture`; do not commit directly to `main`. Keep migrations additive and test-first. Arabic is the default locale and must render RTL; English must render LTR.
