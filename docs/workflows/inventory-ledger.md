# Inventory catalogue and stock ledger

## Catalogue model

- `item_categories`: hospital-owned bilingual reference categories.
- `stock_items`: hospital-unique SKU, Arabic/English names, unit code, and default reorder level.
- `warehouses`: a hospital warehouse anchored to an existing hospital location.
- `storage_locations`: hierarchical shelves/bins inside one warehouse; parent locations cannot cross warehouses.
- `stock_batches`: item-scoped lot identifiers with optional manufacture and expiry dates.
- `stock_balances`: one non-negative quantity per hospital, item, storage location, and optional batch. PostgreSQL `UNIQUE NULLS NOT DISTINCT` prevents duplicate unbatched rows.
- `stock_reorder_rules`: per-item/per-location minimum and target quantities.
- `stock_movements` and `stock_movement_lines`: immutable posted movement history and its item/batch quantities.

## Posting contract

All stock mutations use `public.post_stock_movement(p_hospital_id, p_movement_type, p_source_location_id, p_destination_location_id, p_idempotency_key, p_reference, p_reason, p_lines)`.

- `receipt`, `return`, and `adjustment` add positive quantities at a destination. In this initial ledger, `adjustment` is an inbound correction; a write-off is represented as an `issue` with a reason. A future reconciliation workflow can expose a signed adjustment abstraction while preserving this ledger contract.
- `issue` subtracts from a source; `transfer` subtracts from a source and adds to a distinct destination.
- Each request contains 1–100 unique item/batch lines, positive quantities with at most three decimal places, a reason, and a client-generated idempotency key.
- A repeated key with the identical request returns the original movement ID without posting twice. Reusing a key with a different payload fails.
- The RPC validates hospital membership/permission, active items and locations, batch ownership and expiry for issue/transfer, then writes the posted header, lines, and balance changes in one PostgreSQL transaction.
- Destination/source balance rows are materialized in deterministic item/batch/location order and all affected rows are locked in that same global order before balances change. Any insufficient line aborts the entire transaction; negative balances are also blocked by a database check constraint.
- Clients can read balances and posted history but cannot write balances, movement headers, or movement lines directly. Catalogue writes are limited to inventory managers by RLS and column grants.

## Authorization

`inventory.read` controls reads; `inventory.manage` controls catalogue maintenance and movement posting. The permission helper currently grants hospital-wide assignments only. Department/location-scoped role assignments fail closed until entity-aware scope predicates are implemented.

## Operational notes

- All quantities use `numeric(14,3)`; do not use floating-point arithmetic for persisted stock.
- Expired batches cannot be issued or transferred. Receipts/returns can be recorded for expired lots so that quarantined/returned stock remains traceable; operational disposition is a separate workflow.
- Do not edit posted movements. Corrections must be compensating movements with a reason.
- No hosted project is linked. These migrations and tests are validated against the isolated local Postgres stack only.
