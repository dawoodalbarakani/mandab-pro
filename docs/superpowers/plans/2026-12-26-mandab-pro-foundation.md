# MANDAB Pro Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the first runnable MANDAB Pro foundation: a TypeScript monorepo with web and mobile shells, shared domain/localization packages, Supabase migration baseline, and automated quality checks.

**Architecture:** Keep Next.js and Expo as separate clients in one pnpm workspace. Share only domain contracts, validation, and translations initially; keep platform-specific UI in each app. Supabase PostgreSQL migrations define the authoritative schema and security boundary.

**Tech Stack:** TypeScript, pnpm workspaces, Turborepo, Next.js App Router, Expo / React Native, Supabase CLI/PostgreSQL, Vitest, ESLint, Prettier, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-26-mandab-pro-system-design.md`

## Global Constraints

- Product name is **MANDAB Pro**.
- Web uses Next.js with TypeScript; mobile uses Expo / React Native with TypeScript.
- Arabic is the default initial locale; English is selectable; Arabic uses RTL and English uses LTR.
- PostgreSQL is the system of record; use Supabase Auth and RLS.
- No Supabase service-role key may be shipped to either client.
- Use synthetic data only; do not commit credentials, patient data, staff personal data, or real inventory exports.
- First release is online-first; no offline stock writes.
- All stock-affecting operations must be transactional; posted movements and audit history are append-only.
- No patient records, pharmacy, procurement, or maintenance work orders in this foundation scope.
- Work on `design/mandab-pro-architecture`; do not modify `main`.

## Review Focus

- Missing or malformed environment variables must fail safely without exposing secrets — test configuration parsing and sanitized error output in Task 1.
- Arabic locale must set RTL and English locale LTR consistently — test shared locale direction mapping in Task 2.
- Unauthenticated or cross-hospital database access must be denied by default — test RLS policies in Task 3.
- A migration must be reproducible from an empty local database — verify clean reset in Task 3.
- Web and mobile shells must not import platform-incompatible shared UI — enforce package boundaries with typecheck/build checks in Task 4.

---

### Task 1: Monorepo workspace and quality baseline

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `turbo.json`
- Create: `tsconfig.base.json`
- Create: `.editorconfig`
- Create: `.env.example`
- Create: `.github/workflows/ci.yml`
- Create: `README.md` (update existing project status and developer setup)
- Create: `packages/config/package.json`
- Create: `packages/config/src/env.ts`
- Test: `packages/config/src/env.test.ts`

**Interfaces:**
- Produces workspace scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Produces `getPublicEnv(input)` returning validated public Supabase URL and anon key or a typed configuration error. It must never read or return a service-role key.

- [ ] **Step 1: Write failing env validation tests** for missing URL, malformed URL, missing anon key, and valid public config.
- [ ] **Step 2: Run** `pnpm --filter @mandab/config test`; expect failure because package and function do not exist.
- [ ] **Step 3: Implement** `getPublicEnv(input: Record<string, string | undefined>)` in `packages/config/src/env.ts`; validate HTTPS URL (allow localhost HTTP for local development) and non-empty anon key.
- [ ] **Step 4: Run** `pnpm --filter @mandab/config test`; expect all env tests to pass.
- [ ] **Step 5: Add** pnpm workspace, shared TypeScript config, Turborepo scripts, lint/format/test scripts, safe `.env.example`, and CI workflow.
- [ ] **Step 6: Run** `pnpm install --lockfile-only` and `pnpm lint && pnpm typecheck && pnpm test`; expect successful lockfile generation and green checks.
- [ ] **Step 7: Commit** as `chore: initialize TypeScript monorepo foundation`.

### Task 2: Shared domain contracts and bilingual locale core

**Files:**
- Create: `packages/domain/package.json`
- Create: `packages/domain/src/identifiers.ts`
- Create: `packages/domain/src/asset.ts`
- Create: `packages/domain/src/inventory.ts`
- Create: `packages/domain/src/index.ts`
- Create: `packages/i18n/package.json`
- Create: `packages/i18n/src/locales.ts`
- Create: `packages/i18n/src/messages/ar.ts`
- Create: `packages/i18n/src/messages/en.ts`
- Create: `packages/i18n/src/index.ts`
- Test: `packages/domain/src/identifiers.test.ts`
- Test: `packages/i18n/src/locales.test.ts`

**Interfaces:**
- `Locale` is `'ar' | 'en'`; `getDirection(locale: Locale): 'rtl' | 'ltr'`.
- Asset status and condition, custody state, inventory movement type, and identifier types are exported from `@mandab/domain`.
- No client-specific React components are exported from shared packages.

- [ ] **Step 1: Write failing tests** for identifier normalization/validation and locale direction mapping.
- [ ] **Step 2: Run** `pnpm --filter @mandab/domain test` and `pnpm --filter @mandab/i18n test`; expect missing package/module failures.
- [ ] **Step 3: Implement** minimal domain types and `getDirection`; include Arabic and English starter labels for navigation and core modules.
- [ ] **Step 4: Run** both package test commands; expect PASS.
- [ ] **Step 5: Run** `pnpm typecheck && pnpm test`; expect workspace green.
- [ ] **Step 6: Commit** as `feat: add shared domain contracts and bilingual locale core`.

### Task 3: Supabase database foundation and access boundary

**Files:**
- Create: `supabase/config.toml`
- Create: `supabase/migrations/202612260001_initial_foundation.sql`
- Create: `supabase/seed.sql` (synthetic reference data only)
- Create: `docs/security/rls-matrix.md`
- Test: `supabase/tests/rls_foundation.test.sql` (or supported pgTAP suite)

**Interfaces:**
- Tables: `hospitals`, `profiles`, `departments`, `locations`, `roles`, `permissions`, `user_roles`.
- Every hospital-owned row includes `hospital_id`; foreign keys preserve hospital scope.
- Authenticated user profile links to `auth.users`; no anonymous data access.
- Initial roles are seeded as reference codes only; permission grants are explicit.

- [ ] **Step 1: Write failing SQL tests** for RLS denial to anon, hospital isolation, and role assignment scope.
- [ ] **Step 2: Run** local Supabase test command; expect missing schema/policy failures.
- [ ] **Step 3: Implement** migration with primary/foreign keys, uniqueness, indexes, helper authorization function, and RLS enabled on every exposed table.
- [ ] **Step 4: Add** policy tests proving a user cannot read or mutate another hospital's records.
- [ ] **Step 5: Run** `supabase db reset` and `supabase test db`; expect clean reset and all SQL tests PASS.
- [ ] **Step 6: Commit** as `feat(db): add hospital identity and RLS foundation`.

### Task 4: Web and mobile application shells

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/app/layout.tsx`
- Create: `apps/web/app/page.tsx`
- Create: `apps/web/app/globals.css`
- Create: `apps/mobile/package.json`
- Create: `apps/mobile/app.json`
- Create: `apps/mobile/app/_layout.tsx`
- Create: `apps/mobile/app/index.tsx`
- Create: `packages/ui/package.json` (tokens only initially)
- Create: `packages/ui/src/tokens.ts`
- Test: `apps/web/app/locale.test.tsx`
- Test: `apps/mobile/app/locale.test.tsx`

**Interfaces:**
- Web root layout resolves locale and applies `lang` and `dir`.
- Mobile root layout applies locale direction consistently.
- Both clients show a minimal branded MANDAB Pro shell and module entry points; no fake operational data.
- Public Supabase config is read through `@mandab/config`.

- [ ] **Step 1: Write failing tests** asserting Arabic root direction is RTL and English is LTR for both clients.
- [ ] **Step 2: Run** targeted client tests; expect failures before shell implementation.
- [ ] **Step 3: Implement** minimal Next.js and Expo shells with locale switch and module navigation placeholders.
- [ ] **Step 4: Run** targeted tests and confirm both locale cases pass.
- [ ] **Step 5: Run** `pnpm lint && pnpm typecheck && pnpm test && pnpm build`; expect all configured workspace checks to pass.
- [ ] **Step 6: Commit** as `feat: add bilingual web and mobile application shells`.

### Task 5: First vertical slice — asset registry contract and migration

**Files:**
- Create: `supabase/migrations/202612260002_asset_registry.sql`
- Create: `packages/domain/src/asset-schema.ts`
- Create: `packages/domain/src/asset-schema.test.ts`
- Create: `docs/workflows/asset-registration.md`
- Test: `supabase/tests/asset_registry.test.sql`

**Interfaces:**
- Asset record contains immutable internal ID, hospital-scoped unique asset tag, category, description, manufacturer/model/serial, acquisition metadata, condition, status, and location.
- Asset lifecycle events are append-only; updates to current-state fields must record an audit event.
- QR/barcode encodes an opaque stable lookup identifier only.

- [ ] **Step 1: Write failing validation and database tests** for duplicate asset tag, missing required category, invalid status, and unauthorized cross-hospital access.
- [ ] **Step 2: Run** targeted tests; expect missing schema/validator failures.
- [ ] **Step 3: Implement** shared asset schema and database tables/indexes/RLS/event append policy.
- [ ] **Step 4: Run** targeted tests and migration reset; expect PASS.
- [ ] **Step 5: Commit** as `feat(assets): add secure asset registry foundation`.

## Closing verification

- [ ] Run full workspace checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- [ ] Run database checks: `supabase db reset && supabase test db`.
- [ ] Verify no secrets or real hospital/person data are present in tracked files.
- [ ] Verify every exposed table has RLS enabled and cross-hospital tests pass.
- [ ] Perform a separate final self-review if no independent reviewer tool is available; report that limitation clearly.

## Execution notes

- This plan is intentionally the first foundation milestone, not the entire hospital system. Custody, stock transactions, audit reconciliation, QR/barcode printing, notifications, reporting, production deployment, and backup/restore each require their own test-first follow-up plans after the foundation is verified.
- Native in-session execution is the available path in this environment. A separate subagent dispatcher is not available; final review must therefore be identified as self-review.
