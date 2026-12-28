import { NextRequest, NextResponse } from 'next/server';
import { deleteDrizzleSession, extractBearerToken } from '@/lib/auth-drizzle';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (token) await deleteDrizzleSession(token);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[Auth POST /api/auth/logout]', err);
    return NextResponse.json({ ok: false, error: 'Logout failed.' }, { status: 500 });
  }
}
