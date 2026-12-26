# MANDAB Pro Custody Lifecycle Implementation Plan

> **For agentic workers:** Use the native Superpowers execution workflow. Steps use checkbox syntax and must be completed test-first.

**Goal:** Implement an auditable custody handover lifecycle for hospital assets, including pending acknowledgment, active custody, return, and cancellation.

**Architecture:** PostgreSQL is authoritative. Clients read custody assignments but cannot mutate them directly; narrow authenticated RPC functions call private transaction helpers that validate the actor, hospital membership, and state transition. Shared TypeScript contracts validate forms before submission but do not replace database checks.

**Tech Stack:** Supabase PostgreSQL/Auth/RLS/pgTAP, TypeScript, Vitest, pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-26-mandab-pro-system-design.md` sections 7.2, 8.2, 9, and 11.

## Global Constraints

- Hospital scope is mandatory on every custody record.
- A pending handover never silently replaces the previous active custodian.
- A recipient must acknowledge their own pending assignment; an authorized custody manager may act on behalf of the hospital.
- A maximum of one pending and one active assignment may exist per asset.
- Assignment history and asset events are append-only from the client perspective.
- No direct client INSERT/UPDATE/DELETE grants on custody assignments.
- No service-role key in web or mobile clients; no patient data.
- Department/location scoped roles must fail closed until entity-aware scope predicates are implemented.

## Approaches

- **Direct client table writes:** rejected because multi-row state transitions and event creation could be split or bypassed.
- **Edge Function workflow:** workable, but adds network hops and duplicates transaction logic outside PostgreSQL.
- **PostgreSQL RPC + private transaction helpers:** selected; keeps state changes atomic, auditable, and close to RLS-protected data.

## Review Focus

- Concurrent acknowledgments for the same asset must serialize and never create two active custodians.
- A recipient cannot acknowledge another user's pending assignment.
- A pending handover must preserve the previous active assignment until acknowledgment commits.
- Assets in retired/disposed states cannot be assigned.
- Cross-hospital asset, recipient, and department references must be rejected by composite foreign keys and function checks.

---

### Task 1: Shared custody domain contracts

**Files:**

- Create: `packages/domain/src/custody.ts`
- Create: `packages/domain/src/custody.test.ts`
- Modify: `packages/domain/src/index.ts`

**Interfaces:**

- `CustodyStatus = 'pending_acknowledgment' | 'active' | 'superseded' | 'returned' | 'cancelled'`.
- `CreateCustodyHandoverInput` contains `assetId`, `hospitalId`, `recipientUserId`, optional `recipientDepartmentId`, and `reason`.
- `validateCustodyHandover(input)` normalizes and validates the input; reason is required and limited to 500 characters.
- `canAcknowledgeCustodyHandover(status, assignedUserId, actorUserId)` returns true only for a pending assignment addressed to the actor.

- [x] Step 1: Write tests for valid normalization, missing recipient, missing reason, oversized reason, and recipient-only acknowledgment.
- [x] Step 2: Run `pnpm --filter @mandab/domain test`; expect the new tests to fail because custody exports do not exist.
- [x] Step 3: Implement the minimal types and validators in `packages/domain/src/custody.ts` and export them.
- [x] Step 4: Run `pnpm --filter @mandab/domain test`; expect all domain tests to pass.

### Task 2: Database custody state machine

**Files:**

- Create via `supabase migration new custody_lifecycle`: `supabase/migrations/<generated>_custody_lifecycle.sql`
- Create: `supabase/tests/custody_lifecycle.test.sql`
- Create: `docs/workflows/custody-handover.md`

**Interfaces:**

- `public.create_custody_handover(hospital_id, asset_id, recipient_user_id, recipient_department_id, reason) -> uuid`.
- `public.acknowledge_custody_handover(assignment_id) -> uuid`.
- `public.return_custody_assignment(assignment_id, reason) -> uuid`.
- `public.cancel_custody_handover(assignment_id, reason) -> uuid`.
- Public wrappers are SECURITY INVOKER; private helpers are SECURITY DEFINER with empty search_path, explicit `auth.uid()` checks, narrow grants, and hospital permission checks.

- [x] Step 1: Write pgTAP tests for pending creation, recipient-only acknowledgment, previous-custodian preservation, active assignment uniqueness, return, cancellation, invalid asset status, and cross-hospital denial.
- [x] Step 2: Run `supabase test db`; expect the new custody assertions to fail before the migration exists. If the isolated local Supabase stack is unavailable, record the blocker and leave DB verification to the configured CI job.
- [x] Step 3: Generate the migration with `supabase migration new custody_lifecycle` (do not invent a timestamped migration filename).
- [x] Step 4: Implement custody table, partial unique indexes, asset current-custodian projection, permission codes, RLS, least-privilege grants, private transaction helpers, and authenticated RPC wrappers.
- [x] Step 5: Run `supabase migration up && supabase test db`; expect all foundation and custody pgTAP tests to pass. Clean full-stack reset is additionally verified by CI.
- [x] Step 6: Review function grants, SECURITY DEFINER search_path, row-lock ordering, and event append-only behavior.

### Task 3: Shared contract and database handoff documentation

**Files:**

- Modify: `docs/agent/STATUS.md`
- Modify: `docs/agent/NEXT.md`
- Modify: `docs/security/rls-matrix.md`

- [x] Step 1: Document state transitions, actor rules, and the safe-deny treatment of unsupported department/location scopes.
- [x] Step 2: Run `pnpm lint && pnpm typecheck && pnpm test`; expect all checks to pass.
- [x] Step 3: Commit the custody domain, migration, tests, and docs on `design/mandab-pro-architecture`.

## Self-review

The approved design fixes the workflow semantics and the selected database-first approach. The exact department-only custody behavior is deliberately constrained in this first pass: an assigned user is required for acknowledgment; a department may be recorded as organizational context. This avoids an ambiguous acknowledgment actor until department-scoped authorization is implemented. No hosted Supabase project will be created or mutated as part of this plan.
