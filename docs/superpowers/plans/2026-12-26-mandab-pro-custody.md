# MANDAB Pro Custody Lifecycle Implementation Plan

**Goal:** Implement an auditable custody handover lifecycle for hospital assets, including pending acknowledgment, active custody, return, and cancellation.

**Architecture:** Custody state transitions execute only in server-side Drizzle transactions. SQLite and PostgreSQL use separate schemas and dialect-specific transaction behavior behind the same service contract. Clients call application APIs and never mutate custody tables directly.

**Tech Stack:** TypeScript, Drizzle ORM, SQLite, PostgreSQL, Vitest, pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-26-mandab-pro-system-design.md` sections 7.2, 8.2, 9, and 11.

## Global Constraints

- Hospital scope is mandatory on every custody record.
- A pending handover never silently replaces the previous active custodian.
- A recipient must acknowledge their own pending assignment; an authorized custody manager may act on behalf of the hospital.
- A maximum of one pending and one active assignment may exist per asset.
- Assignment history and asset events are append-only from the client perspective.
- No direct browser/mobile INSERT/UPDATE/DELETE access to custody tables.
- Department/location scoped roles must fail closed until entity-aware scope predicates are implemented.

## Current foundation

- Drizzle schemas include custody assignments and asset event records for both SQLite and PostgreSQL.
- Composite tenant foreign keys and partial unique indexes encode hospital and active/pending assignment invariants.
- The service-layer state machine and dialect integration tests remain to be completed.

## Implementation tasks

1. Add typed custody service contracts for handover creation, recipient acknowledgment, return, cancellation, and supersession.
2. Implement each transition in a server-side Drizzle transaction for SQLite and PostgreSQL.
3. Resolve the authenticated actor and hospital membership on the server; never trust client-supplied identity as authorization.
4. Lock or serialize the asset/custody rows so concurrent acknowledgments cannot create duplicate active custodians.
5. Append immutable asset events in the same transaction as each successful state transition.
6. Add integration tests on both engines for previous-custodian preservation, duplicate active/pending prevention, unauthorized acknowledgment, invalid asset state, cross-hospital references, rollback, and concurrent requests.
7. Expose narrow application API endpoints; return success only after the transaction commits.

## Acceptance criteria

- A pending handover preserves the existing active custodian until acknowledgment commits.
- A recipient cannot acknowledge another user's assignment.
- Return and cancellation preserve the full assignment history.
- Every transition is atomic with its corresponding asset event.
- Both SQLite and PostgreSQL pass the same behavioral test suite.
