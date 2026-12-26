import { describe, expect, it } from 'vitest';
import { resolveDatabaseConfig } from './config';

describe('resolveDatabaseConfig', () => {
  it('defaults development to SQLite', () => {
    expect(resolveDatabaseConfig({ NODE_ENV: 'development' })).toEqual({
      dialect: 'sqlite',
      url: './.data/mandab-dev.sqlite',
    });
  });

  it('defaults production to PostgreSQL', () => {
    expect(() =>
      resolveDatabaseConfig({ NODE_ENV: 'production' }),
    ).toThrow('DATABASE_URL is required');
  });

  it('uses PostgreSQL in production when a URL is supplied', () => {
    expect(
      resolveDatabaseConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://app:secret@db.example/mandab',
      }),
    ).toEqual({
      dialect: 'postgresql',
      url: 'postgresql://app:secret@db.example/mandab',
    });
  });

  it('allows SQLite to be explicitly selected in production', () => {
    expect(
      resolveDatabaseConfig({
        NODE_ENV: 'production',
        DATABASE_DIALECT: 'sqlite',
        SQLITE_DATABASE_URL: '/var/lib/mandab/production.sqlite',
      }),
    ).toEqual({
      dialect: 'sqlite',
      url: '/var/lib/mandab/production.sqlite',
    });
  });

  it('rejects unsupported dialects and mismatched URLs', () => {
    expect(() =>
      resolveDatabaseConfig({ DATABASE_DIALECT: 'mysql' }),
    ).toThrow('DATABASE_DIALECT');
    expect(() =>
      resolveDatabaseConfig({
        DATABASE_DIALECT: 'sqlite',
        DATABASE_URL: 'postgres://db.example/mandab',
      }),
    ).toThrow('PostgreSQL URL');
  });
});
