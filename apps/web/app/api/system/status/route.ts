import { NextResponse } from 'next/server';
import { resolveDatabaseConfig } from '@mandab/db';

export const dynamic = 'force-dynamic';

export function GET() {
  try {
    const config = resolveDatabaseConfig();
    return NextResponse.json(
      {
        databaseConfigured: true,
        dialect: config.dialect,
        configuration: 'configured-unverified',
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        databaseConfigured: false,
        dialect: null,
        configuration: 'missing',
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  }
}
