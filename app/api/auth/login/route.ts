import { NextRequest, NextResponse } from "next/server";
import { createSession, verifyPassword } from "@/lib/auth";
import { getDb } from "@/lib/sqlite";
import { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const loginFailures = new Map<string, { count: number; resetAt: number }>();

function getLoginKey(req: NextRequest, username: string): string {
  // In production, the reverse proxy must overwrite these headers rather than append client input.
  const address =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return `${address.slice(0, 80)}:${username}`;
}

function isLoginRateLimited(key: string): boolean {
  const now = Date.now();
  for (const [entryKey, entry] of loginFailures) {
    if (entry.resetAt <= now) loginFailures.delete(entryKey);
  }
  const entry = loginFailures.get(key);
  return Boolean(entry && entry.count >= LOGIN_MAX_FAILURES && entry.resetAt > now);
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || entry.resetAt <= now) {
    loginFailures.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (loginFailures.size > 5000) {
    const oldest = loginFailures.keys().next().value;
    if (oldest) loginFailures.delete(oldest);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const loginKey = getLoginKey(req, username);
    if (isLoginRateLimited(loginKey)) {
      return NextResponse.json(
        { ok: false, error: "Too many failed sign-in attempts. Try again in 15 minutes." },
        { status: 429, headers: { "Retry-After": "900" } }
      );
    }

    if (username.length < 3 || username.length > 128 || password.length <= 3 || password.length > 256) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid username (3–128 chars) and password (4–256 chars)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const row = db
      .prepare(`
        SELECT id, username, password_hash, display_name_en, display_name_ar, role, department_id, active, created_at
        FROM users WHERE username = ?
      `)
      .get(username) as Record<string, unknown> | undefined;

    if (!row || !verifyPassword(password, String(row.password_hash))) {
      recordLoginFailure(loginKey);
      return NextResponse.json(
        { ok: false, error: "Invalid username or password." },
        { status: 401 }
      );
    }

    if (Number(row.active) !== 1) {
      return NextResponse.json(
        { ok: false, error: "This user account has been deactivated." },
        { status: 403 }
      );
    }

    loginFailures.delete(loginKey);
    const { token } = createSession(db, String(row.id));
    const response = NextResponse.json({
      ok: true,
      user: {
        id: String(row.id),
        username: String(row.username),
        displayName: {
          en: String(row.display_name_en),
          ar: String(row.display_name_ar),
        },
        role: String(row.role) as UserRole,
        departmentId: typeof row.department_id === "string" ? row.department_id : null,
        active: true,
        createdAt: String(row.created_at),
      },
    });
    response.cookies.set("mandab_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (err) {
    console.error("[Auth POST /api/auth/login]", err);
    return NextResponse.json({ ok: false, error: "Sign-in failed." }, { status: 500 });
  }
}
