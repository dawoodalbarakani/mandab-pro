import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { resolveDatabaseConfig } from './config';

export { resolveDatabaseConfig } from './config';
export type { DatabaseConfig, DatabaseDialect } from './config';

export async function createDatabase() {
  const config = resolveDatabaseConfig();

  if (config.dialect === 'sqlite') {
    if (config.url !== ':memory:') {
      const filePath = isAbsolute(config.url)
        ? config.url
        : resolve(process.cwd(), config.url);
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
    return {
      dialect: 'sqlite' as const,
      db,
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
  return {
    dialect: 'postgresql' as const,
    db,
    close: () => client.end(),
  };
}
