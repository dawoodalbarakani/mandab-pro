import { NextRequest, NextResponse } from "next/server";
import { createSession, verifyPassword } from "@/lib/auth";
import { getDb } from "@/lib/sqlite";
import { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (username.length < 3 || password.length <= 3) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid username (3+ chars) and password (>3 chars)." },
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

    const { token } = createSession(db, String(row.id));
    const response = NextResponse.json({
      ok: true,
      token,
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
