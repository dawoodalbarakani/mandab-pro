import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { getDb, insertAuditLog, readFullState, runTransaction } from "@/lib/sqlite";
import { generateId } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const setupToken = typeof body.setupToken === "string" ? body.setupToken : "";
    if (setupToken.length > 256) {
      return NextResponse.json({ ok: false, error: "Invalid setup token." }, { status: 400 });
    }
    const expectedSetupToken = process.env.INITIAL_ADMIN_SETUP_TOKEN;
    if (process.env.NODE_ENV === "production" && !expectedSetupToken) {
      return NextResponse.json(
        { ok: false, error: "Initial setup is disabled until INITIAL_ADMIN_SETUP_TOKEN is configured." },
        { status: 503 }
      );
    }
    if (expectedSetupToken) {
      const provided = Buffer.from(setupToken);
      const expected = Buffer.from(expectedSetupToken);
      const valid = provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
      if (!valid) {
        return NextResponse.json(
          { ok: false, error: "A valid initial setup token is required." },
          { status: 403 }
        );
      }
    }
    const displayNameEn =
      typeof body.displayNameEn === "string" && body.displayNameEn.trim()
        ? body.displayNameEn.trim().slice(0, 100)
        : username;
    const displayNameAr =
      typeof body.displayNameAr === "string" && body.displayNameAr.trim()
        ? body.displayNameAr.trim().slice(0, 100)
        : displayNameEn;

    if (username.length < 3 || username.length > 128 || !/^[a-z0-9._-]+$/.test(username)) {
      return NextResponse.json(
        { ok: false, error: "Username must be at least 3 characters (letters, numbers, ., _, -)." },
        { status: 400 }
      );
    }
    if (password.length < 12 || password.length > 256) {
      return NextResponse.json(
        { ok: false, error: "Password must be between 12 and 256 characters." },
        { status: 400 }
      );
    }

    interface CreatedAdmin {
      id: string;
      username: string;
      displayName: { en: string; ar: string };
      role: "system_admin";
      departmentId: null;
      active: true;
      createdAt: string;
      token: string;
    }

    const db = getDb();
    let created: CreatedAdmin | undefined;

    runTransaction(db, () => {
      const countRow = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
      if (countRow.cnt > 0) {
        throw new Error("ALREADY_INITIALIZED");
      }
      const id = generateId("USR");
      const now = new Date().toISOString();
      const pwHash = hashPassword(password);
      db.prepare(`
        INSERT INTO users (id, username, password_hash, display_name_en, display_name_ar, role, department_id, active, created_at)
        VALUES (?, ?, ?, ?, ?, 'system_admin', NULL, 1, ?)
      `).run(id, username, pwHash, displayNameEn, displayNameAr, now);

      const { token } = createSession(db, id);
      insertAuditLog(
        db,
        "system_admin",
        "admin.user_create",
        "user",
        id,
        `Created initial System Administrator account (${username}).`,
        `إنشاء حساب مدير النظام الأول (${username}).`,
        { en: displayNameEn, ar: displayNameAr }
      );
      created = {
        id,
        username,
        displayName: { en: displayNameEn, ar: displayNameAr },
        role: "system_admin",
        departmentId: null,
        active: true,
        createdAt: now,
        token,
      };
    });

    const result = created as CreatedAdmin | undefined;
    if (!result) {
      return NextResponse.json({ ok: false, error: "Setup failed." }, { status: 500 });
    }
    const { token, ...user } = result;
    const response = NextResponse.json({ ok: true, user, state: readFullState(db) });
    response.cookies.set("mandab_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (err) {
    if (err instanceof Error && err.message === "ALREADY_INITIALIZED") {
      return NextResponse.json(
        { ok: false, error: "An administrator account already exists. Please sign in." },
        { status: 409 }
      );
    }
    console.error("[Auth POST /api/auth/setup]", err);
    return NextResponse.json({ ok: false, error: "Failed to initialize account." }, { status: 500 });
  }
}
