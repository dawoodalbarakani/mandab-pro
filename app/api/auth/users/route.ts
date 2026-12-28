import { NextRequest, NextResponse } from "next/server";
import { hashPassword, resolveRequestActor } from "@/lib/auth";
import { hasPermission, ROLES } from "@/lib/rbac";
import { getDb, insertAuditLog, readFullState, runTransaction } from "@/lib/sqlite";
import { UserRole } from "@/lib/types";
import { generateId } from "@/lib/utils";

export const dynamic = "force-dynamic";

const VALID_ROLES = new Set<string>(ROLES.map((r) => r.id));

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const db = getDb();
    const actor = resolveRequestActor(db, req, body.demoRole);
    if (!actor) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }
    if (!hasPermission(actor.role, "admin:manage")) {
      return NextResponse.json(
        { ok: false, error: "Only System Administrators can create user accounts." },
        { status: 403 }
      );
    }

    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const displayNameEn =
      typeof body.displayNameEn === "string" && body.displayNameEn.trim()
        ? body.displayNameEn.trim().slice(0, 100)
        : username;
    const displayNameAr =
      typeof body.displayNameAr === "string" && body.displayNameAr.trim()
        ? body.displayNameAr.trim().slice(0, 100)
        : displayNameEn;
    const roleRaw = typeof body.role === "string" ? body.role : "";
    const departmentId =
      typeof body.departmentId === "string" && body.departmentId.trim()
        ? body.departmentId.trim()
        : null;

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
    if (!VALID_ROLES.has(roleRaw)) {
      return NextResponse.json({ ok: false, error: "Invalid role." }, { status: 400 });
    }
    if ((roleRaw === "department_custodian" || roleRaw === "biomedical_staff") && !departmentId) {
      return NextResponse.json(
        { ok: false, error: "A department must be assigned to department-scoped user roles." },
        { status: 400 }
      );
    }
    if (departmentId && !db.prepare("SELECT 1 FROM departments WHERE id = ?").get(departmentId)) {
      return NextResponse.json({ ok: false, error: "Selected department does not exist." }, { status: 400 });
    }

    runTransaction(db, () => {
      const exists = db.prepare("SELECT 1 FROM users WHERE username = ?").get(username);
      if (exists) {
        throw new Error("USERNAME_TAKEN");
      }
      const id = generateId("USR");
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO users (id, username, password_hash, display_name_en, display_name_ar, role, department_id, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(id, username, hashPassword(password), displayNameEn, displayNameAr, roleRaw as UserRole, departmentId, now);

      insertAuditLog(
        db,
        actor.role,
        "admin.user_create",
        "user",
        id,
        `Created user account ${username} (${roleRaw}).`,
        `إنشاء حساب المستخدم ${username} (${roleRaw}).`,
        actor.displayName
      );
    });

    return NextResponse.json({ ok: true, state: readFullState(db) });
  } catch (err) {
    if (err instanceof Error && err.message === "USERNAME_TAKEN") {
      return NextResponse.json({ ok: false, error: "Username already exists." }, { status: 409 });
    }
    console.error("[Auth POST /api/auth/users]", err);
    return NextResponse.json({ ok: false, error: "Failed to create user." }, { status: 500 });
  }
}
