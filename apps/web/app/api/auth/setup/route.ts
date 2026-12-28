import { NextRequest, NextResponse } from 'next/server';
import { createDrizzleSession, hashPassword, countDrizzleUsers } from '@/lib/auth-drizzle';
import { getDatabase } from '@/lib/database';
import { generateId } from '@mandab/domain/legacy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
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

    const database = await getDatabase();
    if (await countDrizzleUsers()) {
      return NextResponse.json(
        { ok: false, error: 'An administrator account already exists. Please sign in.' },
        { status: 409 },
      );
    }

    const id = generateId('USR');
    const now = new Date().toISOString();
    await database.legacyAuth.createInitialAdmin({
      id,
      username,
      passwordHash: hashPassword(password),
      displayNameEn,
      displayNameAr,
      createdAt: now,
      auditId: generateId('AUD'),
    });
    const { token } = await createDrizzleSession(id);
    return NextResponse.json({
      ok: true,
      token,
      user: {
        id,
        username,
        displayName: { en: displayNameEn, ar: displayNameAr },
        role: 'system_admin',
        departmentId: null,
        active: true,
        createdAt: now,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_INITIALIZED') {
      return NextResponse.json(
        { ok: false, error: 'An administrator account already exists. Please sign in.' },
        { status: 409 },
      );
    }
    console.error('[Auth POST /api/auth/setup]', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to initialize account.' },
      { status: 500 },
    );
  }
}
