import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase } from './index';
import * as postgresSchema from './schema/postgres';
import * as sqliteSchema from './schema/sqlite';

// The integration suite uses the disposable databases provisioned and migrated by CI.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TestDatabase = any;

const base = {
  hospitalId: 'hospital-1',
  actorId: 'user-1',
  movementType: 'receipt' as const,
  destinationLocationId: 'location-1',
  idempotencyKey: 'request-0001',
  reason: 'Initial receipt',
  lines: [{ itemId: 'item-1', quantityMilli: 1250 }],
};

describe('normalizeStockMovementInput', () => {
  it('normalizes and sorts line items for stable request fingerprints', () => {
    const result = normalizeStockMovementInput({
      ...base,
      lines: [
        { itemId: 'item-b', quantityMilli: 2000 },
        { itemId: 'item-a', quantityMilli: 1000 },
      ],
    });
    expect(result.lines.map((line) => line.itemId)).toEqual(['item-a', 'item-b']);
    expect(result.reason).toBe('Initial receipt');
    expect(result.sourceLocationId).toBeNull();
  });

  it('rejects duplicate item and batch pairs', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        lines: [
          { itemId: 'item-1', quantityMilli: 1000 },
          { itemId: 'item-1', batchId: null, quantityMilli: 2000 },
        ],
      }),
    ).toThrow('Duplicate item/batch');
  });

  it('rejects non-positive, unsafe, and over-limit quantities', () => {
    for (const quantityMilli of [0, -1, 1.5, Number.MAX_SAFE_INTEGER, 999999999001]) {
      expect(() =>
        normalizeStockMovementInput({
          ...base,
          lines: [{ itemId: 'item-1', quantityMilli }],
        }),
      ).toThrow('Line quantity');
    }
  });

  it('enforces movement source and destination semantics', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'issue',
      }),
    ).toThrow('Invalid source/destination');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'transfer',
        sourceLocationId: 'same',
        destinationLocationId: 'same',
      }),
    ).toThrow('Invalid source/destination');
  });

  it('rejects unsupported movement types at runtime', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        movementType: 'unknown' as never,
      }),
    ).toThrow('Unsupported stock movement type');
  });

  it('rejects malformed line objects and location identifiers', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        lines: [null as never],
      }),
    ).toThrow('Each line requires an item ID');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        destinationLocationId: 42 as never,
      }),
    ).toThrow('location IDs must be strings');
  });

  it('rejects malformed idempotency keys and empty reasons', () => {
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        idempotencyKey: 'short',
      }),
    ).toThrow('Invalid idempotency key');
    expect(() =>
      normalizeStockMovementInput({
        ...base,
        reason: '   ',
      }),
    ).toThrow('Movement reason');
  });
});

describe.skipIf(process.env.MANDAB_INTEGRATION_TESTS !== '1')(
  'inventory transaction integration',
  () => {
    const connections: Array<{ close: () => Promise<void> | void }> = [];

    afterAll(async () => {
      await Promise.all(connections.map((connection) => connection.close()));
    });

    it.each(['sqlite', 'postgresql'] as const)(
      'preserves ledger atomicity, idempotency, and balance integrity on %s',
      async (dialect) => {
        const previousDialect = process.env.DATABASE_DIALECT;
        process.env.DATABASE_DIALECT = dialect;
        const connection = await createDatabase();
        connections.push(connection);

        // The schema is selected by the same dialect as the runtime connection.
        const schema = dialect === 'sqlite' ? sqliteSchema : postgresSchema;
        const db = connection.db as TestDatabase;
        const hospitalId = randomUUID();
        const actorId = randomUUID();
        const unauthorizedActorId = randomUUID();
        const roleId = randomUUID();
        const permissionId = randomUUID();
        const categoryId = randomUUID();
        const baseLocationId = randomUUID();
        const warehouseId = randomUUID();
        const storageLocationId = randomUUID();
        const itemOneId = randomUUID();
        const itemTwoId = randomUUID();

        try {
          await db.insert(schema.hospitals).values({
            id: hospitalId,
            code: `IT-${hospitalId}`,
            nameAr: 'مستشفى اختباري',
            nameEn: 'Integration Hospital',
          });
          await db.insert(schema.profiles).values([
            { id: actorId, displayName: 'Inventory Operator' },
            { id: unauthorizedActorId, displayName: 'Unauthorized Operator' },
          ]);
          await db.insert(schema.roles).values({
            id: roleId,
            code: `inventory-${hospitalId}`,
            nameAr: 'مسؤول المخزون',
            nameEn: 'Inventory Manager',
          });
          await db.insert(schema.permissions).values({
            id: permissionId,
            code: 'inventory.manage',
            description: 'Manage inventory',
          });
          await db.insert(schema.rolePermissions).values({ roleId, permissionId });
          await db.insert(schema.userRoles).values({
            hospitalId,
            userId: actorId,
            roleId,
            scopeType: 'hospital',
            scopeId: null,
          });
          await db.insert(schema.locations).values({
            id: baseLocationId,
            hospitalId,
            code: `BASE-${hospitalId}`,
            nameAr: 'المستودع الرئيسي',
            nameEn: 'Main Warehouse',
            locationType: 'store',
          });
          await db.insert(schema.warehouses).values({
            id: warehouseId,
            hospitalId,
            code: `WH-${hospitalId}`,
            nameAr: 'المستودع',
            nameEn: 'Warehouse',
            baseLocationId,
          });
          await db.insert(schema.storageLocations).values({
            id: storageLocationId,
            hospitalId,
            warehouseId,
            code: `BIN-${hospitalId}`,
            nameAr: 'رف الاختبار',
            nameEn: 'Test Bin',
            locationType: 'bin',
          });
          await db.insert(schema.itemCategories).values({
            id: categoryId,
            hospitalId,
            code: `CAT-${hospitalId}`,
            nameAr: 'مستهلكات',
            nameEn: 'Consumables',
          });
          await db.insert(schema.stockItems).values([
            {
              id: itemOneId,
              hospitalId,
              sku: `SKU-1-${hospitalId}`,
              categoryId,
              nameAr: 'صنف أول',
              nameEn: 'Item One',
              unitCode: 'piece',
              createdBy: actorId,
            },
            {
              id: itemTwoId,
              hospitalId,
              sku: `SKU-2-${hospitalId}`,
              categoryId,
              nameAr: 'صنف ثان',
              nameEn: 'Item Two',
              unitCode: 'piece',
              createdBy: actorId,
            },
          ]);

          const service = connection.inventory;
          const issueInput = (idempotencyKey: string, quantityMilli: number) => ({
            hospitalId,
            actorId,
            movementType: 'issue' as const,
            sourceLocationId: storageLocationId,
            idempotencyKey,
            reason: 'Integration test issue',
            lines: [{ itemId: itemOneId, quantityMilli }],
          });
          const readBalance = async (itemId: string) => {
            const rows = await db
              .select({ quantityMilli: schema.stockBalances.quantityMilli })
              .from(schema.stockBalances)
              .where(
                // The unique item/location pair is sufficient within this generated test tenant.
                (await import('drizzle-orm')).and(
                  (await import('drizzle-orm')).eq(schema.stockBalances.hospitalId, hospitalId),
                  (await import('drizzle-orm')).eq(schema.stockBalances.itemId, itemId),
                  (await import('drizzle-orm')).eq(
                    schema.stockBalances.storageLocationId,
                    storageLocationId,
                  ),
                ),
              )
              .limit(1);
            return rows[0]?.quantityMilli ?? 0;
          };

          await expect(
            service.postStockMovement({
              hospitalId,
              actorId: unauthorizedActorId,
              movementType: 'receipt',
              destinationLocationId: storageLocationId,
              idempotencyKey: `unauth-${hospitalId}`,
              reason: 'Must be denied',
              lines: [{ itemId: itemOneId, quantityMilli: 1000 }],
            }),
          ).rejects.toThrow('Not authorized');

          const receipt = {
            hospitalId,
            actorId,
            movementType: 'receipt' as const,
            destinationLocationId: storageLocationId,
            idempotencyKey: `receipt-${hospitalId}`,
            reason: 'Initial stock',
            lines: [{ itemId: itemOneId, quantityMilli: 1000 }],
          };
          const posted = await service.postStockMovement(receipt);
          expect(posted.replayed).toBe(false);
          expect(await readBalance(itemOneId)).toBe(1000);

          const replay = await service.postStockMovement(receipt);
          expect(replay).toEqual({ movementId: posted.movementId, replayed: true });
          await expect(
            service.postStockMovement({
              ...receipt,
              lines: [{ itemId: itemOneId, quantityMilli: 2000 }],
            }),
          ).rejects.toThrow('Idempotency key was already used');
          expect(await readBalance(itemOneId)).toBe(1000);

          // The first line is debited before the second fails; the transaction must roll it back.
          await expect(
            service.postStockMovement({
              ...issueInput(`rollback-${hospitalId}`, 200),
              lines: [
                { itemId: itemOneId, quantityMilli: 200 },
                { itemId: itemTwoId, quantityMilli: 200 },
              ],
            }),
          ).rejects.toThrow('Insufficient stock');
          expect(await readBalance(itemOneId)).toBe(1000);
          expect(await readBalance(itemTwoId)).toBe(0);

          const concurrent = await Promise.allSettled([
            service.postStockMovement(issueInput(`concurrent-a-${hospitalId}`, 700)),
            service.postStockMovement(issueInput(`concurrent-b-${hospitalId}`, 700)),
          ]);
          expect(concurrent.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
          expect(concurrent.filter((result) => result.status === 'rejected')).toHaveLength(1);
          expect(await readBalance(itemOneId)).toBe(300);
        } finally {
          if (previousDialect === undefined) {
            delete process.env.DATABASE_DIALECT;
          } else {
            process.env.DATABASE_DIALECT = previousDialect;
          }
        }
      },
    );
  },
);
