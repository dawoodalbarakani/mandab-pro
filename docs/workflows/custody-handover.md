# Custody handover workflow

## State model

`pending_acknowledgment → active → returned` is the normal lifecycle. A new acknowledged handover changes the prior active assignment to `superseded`. An issuer or custody manager may move a pending assignment to `cancelled`.

- A pending handover does not change `assets.current_custodian_user_id`.
- The recipient (or a hospital custody manager acting on their behalf) acknowledges the pending assignment.
- Acknowledgment and supersession happen in one database transaction. The asset row is locked first; assignment rows are then locked in a consistent order.
- Partial unique indexes enforce at most one pending and one active assignment per asset.
- Retired and disposed assets cannot be assigned.
- Recipient and optional department must belong to the same hospital.
- An assigned user is required for acknowledgment. Department is optional organizational context; department-only acknowledgment is deliberately not supported until scoped authorization is fully implemented.

## API surface

All four RPCs require an authenticated user. The public wrappers are `SECURITY INVOKER`; private transaction helpers are `SECURITY DEFINER`, use an empty `search_path`, check `auth.uid()` and hospital permissions, and are not exposed through the Data API schema.

| RPC                            | Allowed actor                         | Effect                                                                                                    |
| ------------------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `create_custody_handover`      | Hospital custody manager              | Creates pending assignment and `custody_requested` event                                                  |
| `acknowledge_custody_handover` | Assigned recipient or custody manager | Supersedes previous active assignment, activates new assignment, updates current custodian, records event |
| `return_custody_assignment`    | Current custodian or custody manager  | Marks assignment returned, clears current custodian, records event                                        |
| `cancel_custody_handover`      | Issuer or custody manager             | Cancels pending assignment and records event                                                              |

Clients have SELECT-only access to `custody_assignments`; direct INSERT/UPDATE/DELETE is revoked. Asset insert/update grants are column-scoped so clients cannot set `current_custodian_user_id`, hospital ownership, QR lookup ID, or creator fields directly.

## Audit and integrity

Custody transitions append `asset_events` rows in the same transaction as the state change. Corrections must use a new workflow transition rather than editing or deleting history. Hospital-scoped composite foreign keys prevent cross-hospital asset and department references. The application must treat the database RPC result as the commit boundary and must not display success before the RPC succeeds.
