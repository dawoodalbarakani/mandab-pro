import { NextRequest, NextResponse } from 'next/server';
import {
  countDrizzleUsers,
  extractBearerToken,
  getDrizzleUserByToken,
  isDemoModeEnabled,
} from '@/lib/auth-drizzle';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const [userCount, user] = await Promise.all([
      countDrizzleUsers(),
      getDrizzleUserByToken(extractBearerToken(req)),
    ]);
    return NextResponse.json({
      hasUsers: userCount > 0,
      demoModeEnabled: isDemoModeEnabled(),
      user,
    });
  } catch (err) {
    console.error('[Auth GET /api/auth/me]', err);
    return NextResponse.json({ error: 'Failed to check authentication status.' }, { status: 500 });
  }
}
