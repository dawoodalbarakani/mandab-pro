import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { getRoleDefinition, ROLES } from './rbac';
import type { UserAccount, UserRole } from '@mandab/domain/legacy';
import { getDatabase } from './database';

const SESSION_DAYS = 7;
const VALID_ROLES = new Set<string>(ROLES.map((role) => role.id));

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex, ...extra] = storedHash.split(':');
  if (!salt || !keyHex || extra.length) return false;
  const stored = Buffer.from(keyHex, 'hex');
  if (stored.length !== 64 || stored.toString('hex') !== keyHex.toLowerCase()) return false;
  const derived = crypto.scryptSync(password, salt, stored.length);
  return crypto.timingSafeEqual(derived, stored);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  return match ? match[1] : null;
}

export function isDemoModeEnabled(): boolean {
  return process.env.ALLOW_DEMO_MODE !== 'false';
}

export async function createDrizzleSession(userId: string) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const database = await getDatabase();
  await database.legacyAuth.createSession({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getDrizzleUserByToken(token: string | null): Promise<UserAccount | null> {
  if (!token) return null;
  const database = await getDatabase();
  const user = await database.legacyAuth.findSessionUser(hashSessionToken(token));
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: { en: user.displayNameEn, ar: user.displayNameAr },
    role: user.role as UserRole,
    departmentId: user.departmentId ?? null,
    active: Number(user.active) === 1,
    createdAt: user.createdAt,
  };
}

export async function deleteDrizzleSession(token: string): Promise<void> {
  const database = await getDatabase();
  await database.legacyAuth.deleteSession(hashSessionToken(token));
}

export async function countDrizzleUsers(): Promise<number> {
  const database = await getDatabase();
  return database.legacyAuth.countUsers();
}

export async function getDrizzleUserByUsername(username: string) {
  const database = await getDatabase();
  return database.legacyAuth.findUserByUsername(username);
}

export async function resolveDrizzleRequestActor(req: NextRequest, fallbackDemoRole?: unknown) {
  const token = extractBearerToken(req);
  if (token) {
    const user = await getDrizzleUserByToken(token);
    if (!user) return null;
    return {
      authenticated: true,
      userId: user.id,
      role: user.role,
      displayName: user.displayName,
    };
  }
  if (!isDemoModeEnabled()) return null;
  const roleValue = typeof fallbackDemoRole === 'string' ? fallbackDemoRole : '';
  if (!VALID_ROLES.has(roleValue)) return null;
  const role = roleValue as UserRole;
  return {
    authenticated: false,
    userId: null,
    role,
    displayName: getRoleDefinition(role).sampleUser,
  };
}
