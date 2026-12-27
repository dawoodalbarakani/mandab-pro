import { createHash } from 'node:crypto';
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';

export type StockMovementType = 'receipt' | 'issue' | 'transfer' | 'adjustment' | 'return';

export interface StockMovementLineInput {
  itemId: string;
  batchId?: string | null;
  /** Integer thousandths; use quantityToMilli() at API boundaries. */
  quantityMilli: number;
}

export interface PostStockMovementInput {
  hospitalId: string;
  actorId: string;
  movementType: StockMovementType;
  sourceLocationId?: string | null;
  destinationLocationId?: string | null;
  idempotencyKey: string;
  reference?: string | null;
  reason: string;
  lines: StockMovementLineInput[];
}

export interface PostStockMovementResult {
  movementId: string;
  replayed: boolean;
}

type RuntimeDatabase = {
  transaction: (
    // Drizzle's transaction builder is dialect-specific; this adapter is intentionally isolated behind this boundary.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    callback: (tx: Record<string, any>) => unknown,
    config?: { behavior?: 'deferred' | 'immediate' | 'exclusive' },
  ) => unknown;
};

// The schema is inferred separately for SQLite and PostgreSQL; table properties are consumed by Drizzle's typed query API.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type InventorySchema = Record<string, any>;

const MAX_QUANTITY_MILLI = 999_999_999_000;
const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$/;

function fail(message: string): never {
  throw new Error(message);
}

export function normalizeStockMovementInput(input: PostStockMovementInput) {
  if (
    typeof input.hospitalId !== 'string' ||
    !input.hospitalId.trim() ||
    typeof input.actorId !== 'string' ||
    !input.actorId.trim()
  ) {
    fail('Hospital and actor are required.');
  }
  if (!['receipt', 'issue', 'transfer', 'adjustment', 'return'].includes(input.movementType)) {
    fail('Unsupported stock movement type.');
  }
  if (typeof input.idempotencyKey !== 'string' || !KEY_PATTERN.test(input.idempotencyKey)) {
    fail('Invalid idempotency key.');
  }
  if (typeof input.reason !== 'string') fail('Movement reason must be 1–500 characters.');
  if (
    input.reference !== undefined &&
    input.reference !== null &&
    typeof input.reference !== 'string'
  )
    fail('Movement reference must not exceed 100 characters.');
  const reason = input.reason.trim();
  if (!reason || reason.length > 500) fail('Movement reason must be 1–500 characters.');
  const reference = input.reference?.trim() || null;
  if (reference && reference.length > 100)
    fail('Movement reference must not exceed 100 characters.');
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 100) {
    fail('A stock movement must contain 1–100 lines.');
  }

  if (
    (input.sourceLocationId != null && typeof input.sourceLocationId !== 'string') ||
    (input.destinationLocationId != null && typeof input.destinationLocationId !== 'string')
  ) {
    fail('Source and destination location IDs must be strings.');
  }
  const sourceLocationId = input.sourceLocationId?.trim() || null;
  const destinationLocationId = input.destinationLocationId?.trim() || null;
  if (
    (input.sourceLocationId != null && !sourceLocationId) ||
    (input.destinationLocationId != null && !destinationLocationId)
  ) {
    fail('Source and destination location IDs must be non-empty strings.');
  }
  const validLocations =
    (['receipt', 'return', 'adjustment'].includes(input.movementType) &&
      sourceLocationId === null &&
      destinationLocationId !== null) ||
    (input.movementType === 'issue' &&
      sourceLocationId !== null &&
      destinationLocationId === null) ||
    (input.movementType === 'transfer' &&
      sourceLocationId !== null &&
      destinationLocationId !== null &&
      sourceLocationId !== destinationLocationId);
  if (!validLocations) fail('Invalid source/destination for movement type.');

  const lines = input.lines
    .map((line) => {
      if (
        !line ||
        typeof line !== 'object' ||
        typeof line.itemId !== 'string' ||
        !line.itemId.trim()
      ) {
        fail('Each line requires an item ID.');
      }
      if (line.batchId != null && (typeof line.batchId !== 'string' || !line.batchId.trim())) {
        fail('Batch ID must be a non-empty string when provided.');
      }
      if (
        !Number.isSafeInteger(line.quantityMilli) ||
        line.quantityMilli <= 0 ||
        line.quantityMilli > MAX_QUANTITY_MILLI
      ) {
        fail('Line quantity must be positive, safe, and no greater than 999999999.000.');
      }
      return {
        itemId: line.itemId.trim(),
        batchId: line.batchId?.trim() || null,
        quantityMilli: line.quantityMilli,
      };
    })
    .sort(
      (a, b) =>
        a.itemId.localeCompare(b.itemId) || (a.batchId ?? '').localeCompare(b.batchId ?? ''),
    );

  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i - 1].itemId === lines[i].itemId && lines[i - 1].batchId === lines[i].batchId) {
      fail('Duplicate item/batch lines are not allowed.');
    }
  }

  return {
    hospitalId: input.hospitalId.trim(),
    actorId: input.actorId.trim(),
    movementType: input.movementType,
    sourceLocationId,
    destinationLocationId,
    idempotencyKey: input.idempotencyKey,
    reference,
    reason,
    lines,
  };
}

function requestHash(payload: ReturnType<typeof normalizeStockMovementInput>): string {
  // Match the ledger contract: actor and idempotency key identify the request,
  // but are not part of the business-payload fingerprint.
  const fingerprint = {
    hospitalId: payload.hospitalId,
    movementType: payload.movementType,
    sourceLocationId: payload.sourceLocationId,
    destinationLocationId: payload.destinationLocationId,
    reference: payload.reference,
    reason: payload.reason,
    lines: payload.lines,
  };
  return createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
}

export function createInventoryService(
  database: object,
  schema: object,
  dialect: 'sqlite' | 'postgresql',
) {
  const runtimeDatabase = database as RuntimeDatabase;
  const tables = schema as InventorySchema;
  async function postStockMovement(
    input: PostStockMovementInput,
  ): Promise<PostStockMovementResult> {
    const payload = normalizeStockMovementInput(input);
    const hash = requestHash(payload);
    const {
      hospitals,
      profiles,
      userRoles,
      rolePermissions,
      permissions,
      storageLocations,
      stockItems,
      stockBatches,
      stockBalances,
      stockMovements,
      stockMovementLines,
    } = tables;

    if (dialect === 'sqlite') {
      // better-sqlite3 transactions must stay synchronous: returning a Promise
      // from its transaction callback can commit before awaited work completes.
      const result = runtimeDatabase.transaction(
        (tx) => {
          const grants = tx
            .select({ id: userRoles.id })
            .from(userRoles)
            .innerJoin(profiles, eq(profiles.id, userRoles.userId))
            .innerJoin(rolePermissions, eq(rolePermissions.roleId, userRoles.roleId))
            .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
            .where(
              and(
                eq(userRoles.hospitalId, payload.hospitalId),
                eq(userRoles.userId, payload.actorId),
                eq(userRoles.scopeType, 'hospital'),
                isNull(userRoles.scopeId),
                eq(profiles.isActive, true),
                eq(permissions.code, 'inventory.manage'),
              ),
            )
            .limit(1)
            .all();
          if (grants.length === 0) fail('Not authorized to manage inventory in this hospital.');

          const hospital = tx
            .select({ id: hospitals.id })
            .from(hospitals)
            .where(and(eq(hospitals.id, payload.hospitalId), eq(hospitals.isActive, true)))
            .limit(1)
            .all();
          if (hospital.length === 0) fail('Hospital is missing or inactive.');

          const locationIds = [
            ...new Set(
              [payload.sourceLocationId, payload.destinationLocationId].filter(
                (value): value is string => value !== null,
              ),
            ),
          ];
          const activeLocations = tx
            .select({ id: storageLocations.id })
            .from(storageLocations)
            .where(
              and(
                eq(storageLocations.hospitalId, payload.hospitalId),
                inArray(storageLocations.id, locationIds),
                eq(storageLocations.isActive, true),
              ),
            )
            .all();
          if (activeLocations.length !== locationIds.length) {
            fail('Source or destination location is not active in this hospital.');
          }

          for (const line of payload.lines) {
            const items = tx
              .select({ id: stockItems.id })
              .from(stockItems)
              .where(
                and(
                  eq(stockItems.hospitalId, payload.hospitalId),
                  eq(stockItems.id, line.itemId),
                  eq(stockItems.isActive, true),
                ),
              )
              .limit(1)
              .all();
            if (items.length === 0) fail('Stock item is not active in this hospital.');

            if (line.batchId) {
              const batches = tx
                .select({
                  id: stockBatches.id,
                  expiresOn: stockBatches.expiresOn,
                })
                .from(stockBatches)
                .where(
                  and(
                    eq(stockBatches.hospitalId, payload.hospitalId),
                    eq(stockBatches.itemId, line.itemId),
                    eq(stockBatches.id, line.batchId),
                    eq(stockBatches.isActive, true),
                  ),
                )
                .limit(1)
                .all();
              if (batches.length === 0) fail('Batch does not belong to this item and hospital.');
              const today = new Date().toISOString().slice(0, 10);
              if (
                batches[0].expiresOn &&
                batches[0].expiresOn < today &&
                ['issue', 'transfer'].includes(payload.movementType)
              ) {
                fail('Expired stock cannot be issued or transferred.');
              }
            }
          }

          const inserted = tx
            .insert(stockMovements)
            .values({
              hospitalId: payload.hospitalId,
              movementType: payload.movementType,
              sourceLocationId: payload.sourceLocationId,
              destinationLocationId: payload.destinationLocationId,
              idempotencyKey: payload.idempotencyKey,
              requestHash: hash,
              reference: payload.reference,
              reason: payload.reason,
              createdBy: payload.actorId,
            })
            .onConflictDoNothing()
            .returning({ id: stockMovements.id })
            .all();

          if (inserted.length === 0) {
            const existing = tx
              .select({
                id: stockMovements.id,
                requestHash: stockMovements.requestHash,
              })
              .from(stockMovements)
              .where(
                and(
                  eq(stockMovements.hospitalId, payload.hospitalId),
                  eq(stockMovements.idempotencyKey, payload.idempotencyKey),
                ),
              )
              .limit(1)
              .all();
            if (existing.length === 0)
              fail('Unable to resolve idempotency conflict; retry the request.');
            if (existing[0].requestHash !== hash) {
              fail('Idempotency key was already used for a different movement.');
            }
            return { movementId: existing[0].id, replayed: true };
          }

          const movementId = inserted[0].id;
          for (const line of payload.lines) {
            for (const storageLocationId of locationIds) {
              tx.insert(stockBalances)
                .values({
                  hospitalId: payload.hospitalId,
                  itemId: line.itemId,
                  storageLocationId,
                  batchId: line.batchId,
                })
                .onConflictDoNothing()
                .run();
            }
          }

          for (const line of payload.lines) {
            for (const storageLocationId of [...locationIds].sort()) {
              const rows = tx
                .select({
                  id: stockBalances.id,
                  quantityMilli: stockBalances.quantityMilli,
                })
                .from(stockBalances)
                .where(
                  and(
                    eq(stockBalances.hospitalId, payload.hospitalId),
                    eq(stockBalances.itemId, line.itemId),
                    eq(stockBalances.storageLocationId, storageLocationId),
                    line.batchId
                      ? eq(stockBalances.batchId, line.batchId)
                      : isNull(stockBalances.batchId),
                  ),
                )
                .limit(1)
                .all();
              if (rows.length !== 1) fail('Unable to lock the expected stock balance.');
            }
          }

          for (let index = 0; index < payload.lines.length; index += 1) {
            const line = payload.lines[index];
            tx.insert(stockMovementLines)
              .values({
                hospitalId: payload.hospitalId,
                movementId,
                lineNumber: index + 1,
                itemId: line.itemId,
                batchId: line.batchId,
                quantityMilli: line.quantityMilli,
              })
              .run();

            if (payload.sourceLocationId) {
              const debited = tx
                .update(stockBalances)
                .set({
                  quantityMilli: sql`${stockBalances.quantityMilli} - ${line.quantityMilli}`,
                  updatedAt: new Date(),
                })
                .where(
                  and(
                    eq(stockBalances.hospitalId, payload.hospitalId),
                    eq(stockBalances.itemId, line.itemId),
                    eq(stockBalances.storageLocationId, payload.sourceLocationId),
                    line.batchId
                      ? eq(stockBalances.batchId, line.batchId)
                      : isNull(stockBalances.batchId),
                    gte(stockBalances.quantityMilli, line.quantityMilli),
                  ),
                )
                .returning({ id: stockBalances.id })
                .all();
              if (debited.length !== 1)
                fail(`Insufficient stock for item ${line.itemId} at source location.`);
            }

            if (payload.destinationLocationId) {
              const credited = tx
                .update(stockBalances)
                .set({
                  quantityMilli: sql`${stockBalances.quantityMilli} + ${line.quantityMilli}`,
                  updatedAt: new Date(),
                })
                .where(
                  and(
                    eq(stockBalances.hospitalId, payload.hospitalId),
                    eq(stockBalances.itemId, line.itemId),
                    eq(stockBalances.storageLocationId, payload.destinationLocationId),
                    line.batchId
                      ? eq(stockBalances.batchId, line.batchId)
                      : isNull(stockBalances.batchId),
                    lte(stockBalances.quantityMilli, Number.MAX_SAFE_INTEGER - line.quantityMilli),
                  ),
                )
                .returning({ id: stockBalances.id })
                .all();
              if (credited.length !== 1) fail('Destination balance could not be updated.');
            }
          }
          return { movementId, replayed: false };
        },
        { behavior: 'immediate' },
      ) as PostStockMovementResult;
      return result;
    }

    // Drizzle exposes distinct transaction types for each driver; keep the dialect bridge local to this adapter.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transaction = async (tx: Record<string, any>) => {
      // Authorization is checked in the same transaction as the ledger writes.
      const grants = await tx
        .select({ id: userRoles.id })
        .from(userRoles)
        .innerJoin(profiles, eq(profiles.id, userRoles.userId))
        .innerJoin(rolePermissions, eq(rolePermissions.roleId, userRoles.roleId))
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(
          and(
            eq(userRoles.hospitalId, payload.hospitalId),
            eq(userRoles.userId, payload.actorId),
            eq(userRoles.scopeType, 'hospital'),
            isNull(userRoles.scopeId),
            eq(profiles.isActive, true),
            eq(permissions.code, 'inventory.manage'),
          ),
        )
        .limit(1);
      if (grants.length === 0) fail('Not authorized to manage inventory in this hospital.');

      const hospital = await tx
        .select({ id: hospitals.id })
        .from(hospitals)
        .where(and(eq(hospitals.id, payload.hospitalId), eq(hospitals.isActive, true)))
        .limit(1);
      if (hospital.length === 0) fail('Hospital is missing or inactive.');

      const locationIds = [
        ...new Set(
          [payload.sourceLocationId, payload.destinationLocationId].filter(
            (value): value is string => value !== null,
          ),
        ),
      ];
      const activeLocations = await tx
        .select({ id: storageLocations.id })
        .from(storageLocations)
        .where(
          and(
            eq(storageLocations.hospitalId, payload.hospitalId),
            inArray(storageLocations.id, locationIds),
            eq(storageLocations.isActive, true),
          ),
        );
      if (activeLocations.length !== locationIds.length) {
        fail('Source or destination location is not active in this hospital.');
      }

      for (const line of payload.lines) {
        const items = await tx
          .select({ id: stockItems.id })
          .from(stockItems)
          .where(
            and(
              eq(stockItems.hospitalId, payload.hospitalId),
              eq(stockItems.id, line.itemId),
              eq(stockItems.isActive, true),
            ),
          )
          .limit(1);
        if (items.length === 0) fail('Stock item is not active in this hospital.');

        if (line.batchId) {
          const batches = await tx
            .select({
              id: stockBatches.id,
              expiresOn: stockBatches.expiresOn,
            })
            .from(stockBatches)
            .where(
              and(
                eq(stockBatches.hospitalId, payload.hospitalId),
                eq(stockBatches.itemId, line.itemId),
                eq(stockBatches.id, line.batchId),
                eq(stockBatches.isActive, true),
              ),
            )
            .limit(1);
          if (batches.length === 0) fail('Batch does not belong to this item and hospital.');
          const today = new Date().toISOString().slice(0, 10);
          if (
            batches[0].expiresOn &&
            batches[0].expiresOn < today &&
            ['issue', 'transfer'].includes(payload.movementType)
          ) {
            fail('Expired stock cannot be issued or transferred.');
          }
        }
      }

      const inserted = await tx
        .insert(stockMovements)
        .values({
          hospitalId: payload.hospitalId,
          movementType: payload.movementType,
          sourceLocationId: payload.sourceLocationId,
          destinationLocationId: payload.destinationLocationId,
          idempotencyKey: payload.idempotencyKey,
          requestHash: hash,
          reference: payload.reference,
          reason: payload.reason,
          createdBy: payload.actorId,
        })
        .onConflictDoNothing()
        .returning({ id: stockMovements.id });

      if (inserted.length === 0) {
        const existing = await tx
          .select({
            id: stockMovements.id,
            requestHash: stockMovements.requestHash,
          })
          .from(stockMovements)
          .where(
            and(
              eq(stockMovements.hospitalId, payload.hospitalId),
              eq(stockMovements.idempotencyKey, payload.idempotencyKey),
            ),
          )
          .limit(1);
        if (existing.length === 0)
          fail('Unable to resolve idempotency conflict; retry the request.');
        if (existing[0].requestHash !== hash) {
          fail('Idempotency key was already used for a different movement.');
        }
        return { movementId: existing[0].id, replayed: true };
      }

      const movementId = inserted[0].id;
      const balanceLocations = locationIds;
      for (const line of payload.lines) {
        for (const storageLocationId of balanceLocations) {
          const base = {
            hospitalId: payload.hospitalId,
            itemId: line.itemId,
            storageLocationId,
            batchId: line.batchId,
          };
          await tx.insert(stockBalances).values(base).onConflictDoNothing();
        }
      }

      // Lock all affected balance rows in a stable item/batch/location order.
      for (const line of payload.lines) {
        for (const storageLocationId of [...balanceLocations].sort()) {
          const predicates = [
            eq(stockBalances.hospitalId, payload.hospitalId),
            eq(stockBalances.itemId, line.itemId),
            eq(stockBalances.storageLocationId, storageLocationId),
            line.batchId ? eq(stockBalances.batchId, line.batchId) : isNull(stockBalances.batchId),
          ];
          let query = tx
            .select({
              id: stockBalances.id,
              quantityMilli: stockBalances.quantityMilli,
            })
            .from(stockBalances)
            .where(and(...predicates));
          if (dialect === 'postgresql') query = query.for('update');
          const rows = await query.limit(1);
          if (rows.length !== 1) fail('Unable to lock the expected stock balance.');
        }
      }

      for (let index = 0; index < payload.lines.length; index += 1) {
        const line = payload.lines[index];
        await tx.insert(stockMovementLines).values({
          hospitalId: payload.hospitalId,
          movementId,
          lineNumber: index + 1,
          itemId: line.itemId,
          batchId: line.batchId,
          quantityMilli: line.quantityMilli,
        });

        if (payload.sourceLocationId) {
          const sourcePredicate = and(
            eq(stockBalances.hospitalId, payload.hospitalId),
            eq(stockBalances.itemId, line.itemId),
            eq(stockBalances.storageLocationId, payload.sourceLocationId),
            line.batchId ? eq(stockBalances.batchId, line.batchId) : isNull(stockBalances.batchId),
            gte(stockBalances.quantityMilli, line.quantityMilli),
          );
          const debited = await tx
            .update(stockBalances)
            .set({
              quantityMilli: sql`${stockBalances.quantityMilli} - ${line.quantityMilli}`,
              updatedAt: new Date(),
            })
            .where(sourcePredicate)
            .returning({ id: stockBalances.id });
          if (debited.length !== 1)
            fail(`Insufficient stock for item ${line.itemId} at source location.`);
        }

        if (payload.destinationLocationId) {
          const destinationPredicate = and(
            eq(stockBalances.hospitalId, payload.hospitalId),
            eq(stockBalances.itemId, line.itemId),
            eq(stockBalances.storageLocationId, payload.destinationLocationId),
            line.batchId ? eq(stockBalances.batchId, line.batchId) : isNull(stockBalances.batchId),
            lte(stockBalances.quantityMilli, Number.MAX_SAFE_INTEGER - line.quantityMilli),
          );
          const credited = await tx
            .update(stockBalances)
            .set({
              quantityMilli: sql`${stockBalances.quantityMilli} + ${line.quantityMilli}`,
              updatedAt: new Date(),
            })
            .where(destinationPredicate)
            .returning({ id: stockBalances.id });
          if (credited.length !== 1) fail('Destination balance could not be updated.');
        }
      }

      return { movementId, replayed: false };
    };

    const result = await runtimeDatabase.transaction(transaction);
    return result as PostStockMovementResult;
  }

  return { postStockMovement };
}
