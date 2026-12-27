// Database connection configuration.
export type DatabaseDialect = 'sqlite' | 'postgresql';

export type DatabaseConfig =
  | { dialect: 'sqlite'; url: string }
  | { dialect: 'postgresql'; url: string };

export type DatabaseEnvironment = {
  NODE_ENV?: string;
  DATABASE_DIALECT?: string;
  DATABASE_URL?: string;
  SQLITE_DATABASE_URL?: string;
};

export function resolveDatabaseConfig(
  env: DatabaseEnvironment = process.env,
): DatabaseConfig {
  const requestedDialect = env.DATABASE_DIALECT?.trim().toLowerCase();
  const dialect = requestedDialect || (env.NODE_ENV === 'production' ? 'postgresql' : 'sqlite');

  if (dialect !== 'sqlite' && dialect !== 'postgresql') {
    throw new Error('DATABASE_DIALECT must be either "sqlite" or "postgresql".');
  }

  if (dialect === 'postgresql') {
    const url = env.DATABASE_URL?.trim();
    if (!url) {
      throw new Error('DATABASE_URL is required when DATABASE_DIALECT=postgresql.');
    }
    if (!/^postgres(?:ql)?:\/\//i.test(url)) {
      throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
    }
    return { dialect, url };
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (databaseUrl && /^postgres(?:ql)?:\/\//i.test(databaseUrl)) {
    throw new Error('A PostgreSQL URL cannot be used with DATABASE_DIALECT=sqlite.');
  }

  const url = env.SQLITE_DATABASE_URL?.trim() || './.data/mandab-dev.sqlite';

  if (/^postgres(?:ql)?:\/\//i.test(url)) {
    throw new Error('A PostgreSQL URL cannot be used with DATABASE_DIALECT=sqlite.');
  }

  return { dialect, url };
}
