import BetterSqlite3 from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import * as schema from './schema/legacy-sqlite';
import { createLegacyAuthRepository } from './legacy-auth';

describe('legacy auth repository', () => {
  let client: BetterSqlite3.Database | undefined;

  function createRepository() {
    client = new BetterSqlite3(':memory:');
    client.exec(`
      CREATE TABLE legacy_users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        display_name_en TEXT NOT NULL,
        display_name_ar TEXT NOT NULL,
        role TEXT NOT NULL,
        department_id TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE TABLE legacy_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z'
      );
      CREATE TABLE legacy_audit_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        actor_name_en TEXT NOT NULL,
        actor_name_ar TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        summary_en TEXT NOT NULL,
        summary_ar TEXT NOT NULL
      );
      INSERT INTO legacy_users
        (id, username, password_hash, display_name_en, display_name_ar, role, department_id, active, created_at)
      VALUES
        ('u-active', 'active.user', 'hash', 'Active User', 'مستخدم نشط', 'system_admin', NULL, 1, '2026-01-01T00:00:00.000Z'),
        ('u-inactive', 'inactive.user', 'hash', 'Inactive User', 'مستخدم موقوف', 'auditor', NULL, 0, '2026-01-01T00:00:00.000Z');
    `);
    return createLegacyAuthRepository(drizzle(client, { schema }), schema);
  }

  afterEach(() => {
    client?.close();
    client = undefined;
  });

  it('looks up users and counts active and inactive accounts', async () => {
    const repository = createRepository();
    expect(await repository.countUsers()).toBe(2);
    expect((await repository.findUserByUsername('active.user'))?.id).toBe('u-active');
    expect(await repository.findUserByUsername('missing')).toBeNull();
  });

  it('creates, resolves, and deletes a valid session', async () => {
    const repository = createRepository();
    await repository.createSession({
      tokenHash: 'valid-token-hash',
      userId: 'u-active',
      expiresAt: '2027-01-01T00:00:00.000Z',
    });

    const user = await repository.findSessionUser('valid-token-hash', '2026-12-28T00:00:00.000Z');
    expect(user?.id).toBe('u-active');
    expect(user?.displayNameEn).toBe('Active User');

    await repository.deleteSession('valid-token-hash');
    expect(await repository.findSessionUser('valid-token-hash')).toBeNull();
  });

  it('rejects inactive users and removes expired sessions', async () => {
    const repository = createRepository();
    await repository.createSession({
      tokenHash: 'inactive-token-hash',
      userId: 'u-inactive',
      expiresAt: '2027-01-01T00:00:00.000Z',
    });
    await repository.createSession({
      tokenHash: 'expired-token-hash',
      userId: 'u-active',
      expiresAt: '2026-12-28T00:00:00.000Z',
    });

    expect(await repository.findSessionUser('inactive-token-hash')).toBeNull();
    expect(
      await repository.findSessionUser('expired-token-hash', '2026-12-28T00:00:00.000Z'),
    ).toBeNull();
    const remaining = client?.prepare('SELECT COUNT(*) AS count FROM legacy_sessions').get() as
      { count: number } | undefined;
    expect(remaining?.count).toBe(1);
  });
});
