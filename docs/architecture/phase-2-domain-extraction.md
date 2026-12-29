# Phase 2 — First Domain Extraction

## Scope

The first production-used domain slice is monthly asset depreciation. The calculation now lives in `packages/domain` and is consumed by the existing Next.js depreciation posting command.

The package owns only deterministic calculation rules:

- Straight-line depreciation from depreciable basis, residual value, and useful life.
- Declining-balance depreciation from opening book value and the effective annual policy rate.
- The existing monthly-rate fallback when no positive policy rate is configured.
- Capping at both remaining book value above residual and remaining depreciable basis.
- Currency-minor-unit rounding compatible with the current SQLite posting path.

The API route continues to own authorization, accounting-period checks, policy lookup, SQLite transactions, asset eligibility, account mapping, journal creation, and audit logging. This keeps persistence and orchestration outside the domain package.

## Compatibility and safety

The extraction intentionally preserves the current numeric rounding formula and the order of business validations. Existing integration regression tests remain merge gates. No database schema, seed data, posting transaction, journal mapping, or production storage behavior changes in this phase.

The calculation currently uses JavaScript `number` because the existing SQLite model and posting path use numeric JavaScript values. This is a compatibility boundary, not the final precision model for the PostgreSQL migration. Before moving posting or persistence to PostgreSQL, monetary domain values must move to an explicit decimal representation and be reconciled against historical balances; floating-point arithmetic must not be introduced into the new accounting persistence layer.

## Verification

- Domain unit tests cover straight-line, declining-balance, residual-value cap, exhausted depreciable basis, and invalid input/method cases.
- Root TypeScript checks include the workspace package.
- Next.js production build compiles the consumed workspace package.
- Existing security, inventory, accounting, accounting-period, and lot-reconciliation CI checks remain enabled.

## Next extraction candidates

Extract another pure, deterministic domain rule only after its existing behavior and regression coverage are mapped. Prefer asset lifecycle/eligibility or accounting-period policy next; do not move SQLite access or the large API dispatcher wholesale. PostgreSQL/Prisma work remains a later phase after the domain contracts and data reconciliation strategy are established.
