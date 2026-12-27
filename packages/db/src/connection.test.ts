import { afterEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createDatabase } from './index';

const previousDialect = process.env.DATABASE_DIALECT;
const previousSqliteUrl = process.env.SQLITE_DATABASE_URL;

afterEach(() => {
  if (previousDialect === undefined) {
    delete process.env.DATABASE_DIALECT;
  } else {
    process.env.DATABASE_DIALECT = previousDialect;
  }

  if (previousSqliteUrl === undefined) {
    delete process.env.SQLITE_DATABASE_URL;
  } else {
    process.env.SQLITE_DATABASE_URL = previousSqliteUrl;
  }
});

describe('createDatabase', () => {
  it('opens an in-memory SQLite database and executes SQL', async () => {
    process.env.DATABASE_DIALECT = 'sqlite';
    process.env.SQLITE_DATABASE_URL = ':memory:';

    const connection = await createDatabase();
    try {
      expect(connection.dialect).toBe('sqlite');
      if (connection.dialect !== 'sqlite') {
        throw new Error('Expected SQLite connection');
      }
      expect(connection.db.run(sql`select 1`)).toBeDefined();
    } finally {
      await connection.close();
    }
  });

  it.skipIf(!process.env.DATABASE_URL)(
    'opens PostgreSQL and executes SQL when DATABASE_URL is configured',
    async () => {
      process.env.DATABASE_DIALECT = 'postgresql';

      const connection = await createDatabase();
      try {
        expect(connection.dialect).toBe('postgresql');
        if (connection.dialect !== 'postgresql') {
          throw new Error('Expected PostgreSQL connection');
        }
        await connection.db.execute(sql`select 1`);
      } finally {
        await connection.close();
      }
    },
  );
});
