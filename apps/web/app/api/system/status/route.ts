import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  const rawUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let validUrl = false;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      validUrl = parsed.protocol === 'https:' || parsed.hostname === 'localhost';
    } catch {
      validUrl = false;
    }
  }

  const supabaseConfigured = validUrl && Boolean(anonKey?.trim());

  return NextResponse.json(
    {
      supabaseConfigured,
      configuration: supabaseConfigured ? 'present-unverified' : 'missing',
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
