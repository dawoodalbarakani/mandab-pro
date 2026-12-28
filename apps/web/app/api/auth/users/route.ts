import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, resolveDrizzleRequestActor } from '@/lib/auth-drizzle';
import { hasPermission, ROLES, generateId } from '@mandab/domain/legacy';
import { getDatabase } from '@/lib/database';
import type { UserRole } from '@mandab/domain/legacy';

export const dynamic = 'force-dynamic';

const VALID_ROLES = new Set<string>(ROLES.map((role) => role.id));

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const actor = await resolveDrizzleRequestActor(req, body.demoRole);
    if (!actor || !hasPermission(actor.role, 'admin:manage')) {
      return NextResponse.json(
        { ok: false, error: 'Only System Administrators can create user accounts.' },
        { status: 403 },
      );
    }

    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const displayNameEn =
      typeof body.displayNameEn === 'string' && body.displayNameEn.trim()
        ? body.displayNameEn.trim().slice(0, 100)
        : username;
    const displayNameAr =
      typeof body.displayNameAr === 'string' && body.displayNameAr.trim()
        ? body.displayNameAr.trim().slice(0, 100)
        : displayNameEn;
    const roleRaw = typeof body.role === 'string' ? body.role : '';
    const departmentId =
      typeof body.departmentId === 'string' && body.departmentId.trim()
        ? body.departmentId.trim()
        : null;

    if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      return NextResponse.json(
        { ok: false, error: 'Username must be at least 3 characters (letters, numbers, ., _, -).' },
        { status: 400 },
      );
    }
    if (password.length <= 3) {
      return NextResponse.json(
        { ok: false, error: 'Password must be longer than 3 characters.' },
        { status: 400 },
      );
    }
    if (!VALID_ROLES.has(roleRaw)) {
      return NextResponse.json({ ok: false, error: 'Invalid role.' }, { status: 400 });
    }

    const database = await getDatabase();
    const now = new Date().toISOString();
    await database.legacyAuth.createUser({
      id: generateId('USR'),
      username,
      passwordHash: hashPassword(password),
      displayNameEn,
      displayNameAr,
      role: roleRaw as UserRole,
      departmentId,
      createdAt: now,
      auditId: generateId('AUD'),
      actorRole: actor.role,
      actorNameEn: actor.displayName.en,
      actorNameAr: actor.displayName.ar,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
      return NextResponse.json({ ok: false, error: 'Username already exists.' }, { status: 409 });
    }
    console.error('[Auth POST /api/auth/users]', err);
    return NextResponse.json({ ok: false, error: 'Failed to create user.' }, { status: 500 });
  }
}
