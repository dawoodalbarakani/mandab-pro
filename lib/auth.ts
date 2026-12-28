import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { DatabaseSync } from "node:sqlite";
import { getRoleDefinition, ROLES } from "./rbac";
import { LocalizedText, UserAccount, UserRole } from "./types";

const SESSION_DAYS = 7;
const VALID_ROLES = new Set<string>(ROLES.map((r) => r.id));

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSession(db: DatabaseSync, userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt, new Date().toISOString());
  return { token, expiresAt };
}

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  if (header) {
    const match = header.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
    if (match) return match[1];
  }
  const cookieToken = req.cookies.get("mandab_session")?.value;
  return cookieToken && /^[a-f0-9]{64}$/i.test(cookieToken) ? cookieToken : null;
}

export function getUserByToken(db: DatabaseSync, token: string | null): UserAccount | null {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(`
      SELECT u.id, u.username, u.display_name_en, u.display_name_ar, u.role, u.department_id, u.active, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (Number(row.active) !== 1) return null;
  const expiresMs = new Date(String(row.expires_at)).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }

  return {
    id: String(row.id),
    username: String(row.username),
    displayName: {
      en: String(row.display_name_en),
      ar: String(row.display_name_ar),
    },
    role: String(row.role) as UserRole,
    departmentId: typeof row.department_id === "string" ? row.department_id : null,
    active: Number(row.active) === 1,
    createdAt: String(row.created_at),
  };
}

/**
 * Demo role impersonation is deliberately limited to explicitly enabled local development.
 * Production builds always require a real session, even if the environment flag is mis-set.
 */
export function isDemoModeEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.ALLOW_DEMO_MODE === "true";
}

function isLoopbackRequest(req: NextRequest): boolean {
  const hostname = req.nextUrl.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

export interface ResolvedActor {
  authenticated: boolean;
  userId: string | null;
  departmentId: string | null;
  role: UserRole;
  displayName: LocalizedText;
}

export function resolveRequestActor(
  db: DatabaseSync,
  req: NextRequest,
  fallbackDemoRole?: unknown
): ResolvedActor | null {
  const token = extractBearerToken(req);
  if (token) {
    const user = getUserByToken(db, token);
    if (!user) return null;
    return {
      authenticated: true,
      userId: user.id,
      departmentId: user.departmentId,
      role: user.role,
      displayName: user.displayName,
    };
  }

  if (!isDemoModeEnabled() || !isLoopbackRequest(req)) return null;

  const roleStr = typeof fallbackDemoRole === "string" ? fallbackDemoRole : "";
  if (!VALID_ROLES.has(roleStr)) return null;
  const role = roleStr as UserRole;
  return {
    authenticated: false,
    userId: null,
    departmentId: null,
    role,
    displayName: getRoleDefinition(role).sampleUser,
  };
}
