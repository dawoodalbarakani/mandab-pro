# Inventory catalogue and stock ledger

## Catalogue model

- `item_categories`: hospital-owned bilingual reference categories.
- `stock_items`: hospital-unique SKU, Arabic/English names, unit code, and default reorder level.
- `warehouses`: a hospital warehouse anchored to an existing hospital location.
- `storage_locations`: hierarchical shelves/bins inside one warehouse; parent locations cannot cross warehouses.
- `stock_batches`: item-scoped lot identifiers with optional manufacture and expiry dates.
- `stock_balances`: one non-negative quantity per hospital, item, storage location, and optional batch.
- `stock_reorder_rules`: per-item/per-location minimum and target quantities.
- `stock_movements` and `stock_movement_lines`: immutable posted movement history and its item/batch quantities.

## Posting contract

All stock mutations go through the server-side Drizzle service `database.inventory.postStockMovement()`. Browser and mobile clients call application APIs and never access database drivers or write balances directly.

- `receipt`, `return`, and `adjustment` add positive quantities at a destination. In this initial ledger, `adjustment` is an inbound correction; a write-off is represented as an `issue` with a reason.
- `issue` subtracts from a source; `transfer` subtracts from a source and adds to a distinct destination.
- Each request contains 1–100 unique item/batch lines, positive integer milli-unit quantities, a reason, and a client-generated idempotency key.
- A repeated key with the identical request returns the original movement ID without posting twice. Reusing a key with a different payload fails.
- The service validates hospital membership/permission, active items and locations, batch ownership and expiry for issue/transfer, then writes the posted header, lines, and balance changes in one dialect-specific transaction.
- SQLite uses an immediate write transaction; PostgreSQL locks affected rows in deterministic item/batch/location order. Any insufficient line aborts the entire transaction; negative balances are also blocked by database constraints.
- Posted movements and lines are append-only. Corrections must be compensating movements with a reason.

## Authorization

`inventory.read` controls reads; `inventory.manage` controls catalogue maintenance and movement posting. The permission helper currently grants hospital-wide assignments only. Department/location-scoped role assignments fail closed until entity-aware scope predicates are implemented.

## Operational notes

- Quantities are stored as integer milli-units; convert decimal input with `quantityToMilli()`. Do not use floating-point arithmetic for persisted stock.
- Expired batches cannot be issued or transferred. Receipts/returns can be recorded for expired lots so quarantined/returned stock remains traceable; operational disposition is a separate workflow.
- SQLite and PostgreSQL have separate committed Drizzle migration histories. CI applies both against disposable databases.
- Production database provisioning and backup/restore remain release gates.
