import { NextRequest, NextResponse } from 'next/server';
import { createDrizzleSession, getDrizzleUserByUsername, verifyPassword } from '@/lib/auth-drizzle';
import type { UserRole } from '@mandab/domain/legacy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (username.length < 3 || password.length <= 3) {
      return NextResponse.json(
        { ok: false, error: 'Enter a valid username (3+ chars) and password (>3 chars).' },
        { status: 400 },
      );
    }

    const row = await getDrizzleUserByUsername(username);
    if (!row || !verifyPassword(password, row.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid username or password.' },
        { status: 401 },
      );
    }
    if (Number(row.active) !== 1) {
      return NextResponse.json(
        { ok: false, error: 'This user account has been deactivated.' },
        { status: 403 },
      );
    }

    const { token } = await createDrizzleSession(row.id);
    return NextResponse.json({
      ok: true,
      token,
      user: {
        id: row.id,
        username: row.username,
        displayName: { en: row.displayNameEn, ar: row.displayNameAr },
        role: row.role as UserRole,
        departmentId: row.departmentId ?? null,
        active: true,
        createdAt: row.createdAt,
      },
    });
  } catch (err) {
    console.error('[Auth POST /api/auth/login]', err);
    return NextResponse.json({ ok: false, error: 'Sign-in failed.' }, { status: 500 });
  }
}
