import { and, eq, isNull } from 'drizzle-orm';
import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { resolveDatabaseConfig } from './config';
import { createInventoryService } from './inventory';

export { resolveDatabaseConfig } from './config';
export type { DatabaseConfig, DatabaseDialect } from './config';

export async function createDatabase() {
  const config = resolveDatabaseConfig();

  if (config.dialect === 'sqlite') {
    if (config.url !== ':memory:') {
      const filePath = isAbsolute(config.url) ? config.url : resolve(process.cwd(), config.url);
      mkdirSync(dirname(filePath), { recursive: true });
    }
    const [{ default: SQLite }, { drizzle }, schema] = await Promise.all([
      import('better-sqlite3'),
      import('drizzle-orm/better-sqlite3'),
      import('./schema/sqlite'),
    ]);
    const client = new SQLite(config.url);
    client.pragma('foreign_keys = ON');
    client.pragma('journal_mode = WAL');
    const db = drizzle(client, { schema });
    const hasHospitalPermission = async (
      hospitalId: string,
      userId: string,
      permissionCode: string,
    ) => {
      const rows = await db
        .select({ id: schema.userRoles.id })
        .from(schema.userRoles)
        .innerJoin(schema.profiles, eq(schema.profiles.id, schema.userRoles.userId))
        .innerJoin(
          schema.rolePermissions,
          eq(schema.rolePermissions.roleId, schema.userRoles.roleId),
        )
        .innerJoin(
          schema.permissions,
          eq(schema.permissions.id, schema.rolePermissions.permissionId),
        )
        .where(
          and(
            eq(schema.userRoles.hospitalId, hospitalId),
            eq(schema.userRoles.userId, userId),
            eq(schema.profiles.isActive, true),
            eq(schema.userRoles.scopeType, 'hospital'),
            isNull(schema.userRoles.scopeId),
            eq(schema.permissions.code, permissionCode),
          ),
        )
        .limit(1);
      return rows.length > 0;
    };
    return {
      dialect: 'sqlite' as const,
      db,
      hasHospitalPermission,
      inventory: createInventoryService(db, schema, 'sqlite'),
      close: () => client.close(),
    };
  }

  const [{ Pool }, { drizzle }, schema] = await Promise.all([
    import('pg'),
    import('drizzle-orm/node-postgres'),
    import('./schema/postgres'),
  ]);
  const client = new Pool({ connectionString: config.url });
  const db = drizzle(client, { schema });
  const hasHospitalPermission = async (
    hospitalId: string,
    userId: string,
    permissionCode: string,
  ) => {
    const rows = await db
      .select({ id: schema.userRoles.id })
      .from(schema.userRoles)
      .innerJoin(schema.profiles, eq(schema.profiles.id, schema.userRoles.userId))
      .innerJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.userRoles.roleId))
      .innerJoin(schema.permissions, eq(schema.permissions.id, schema.rolePermissions.permissionId))
      .where(
        and(
          eq(schema.userRoles.hospitalId, hospitalId),
          eq(schema.userRoles.userId, userId),
          eq(schema.profiles.isActive, true),
          eq(schema.userRoles.scopeType, 'hospital'),
          isNull(schema.userRoles.scopeId),
          eq(schema.permissions.code, permissionCode),
        ),
      )
      .limit(1);
    return rows.length > 0;
  };
  return {
    dialect: 'postgresql' as const,
    db,
    hasHospitalPermission,
    inventory: createInventoryService(db, schema, 'postgresql'),
    close: () => client.end(),
  };
}

export type {
  PostStockMovementInput,
  PostStockMovementResult,
  StockMovementLineInput,
  StockMovementType,
} from './inventory';

export { normalizeStockMovementInput } from './inventory';
