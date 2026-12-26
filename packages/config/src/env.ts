export type PublicEnv = { url: string; anonKey: string };

export class PublicConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublicConfigError';
  }
}

export function getPublicEnv(input: Record<string, string | undefined>): PublicEnv {
  const rawUrl = input.NEXT_PUBLIC_SUPABASE_URL ?? input.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = input.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? input.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!rawUrl)
    throw new PublicConfigError('Missing NEXT_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_URL');
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new PublicConfigError('Supabase URL must be a valid URL');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:'))
    throw new PublicConfigError('Supabase URL must use HTTPS except for local development');
  if (!anonKey?.trim())
    throw new PublicConfigError(
      'Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or EXPO_PUBLIC_SUPABASE_ANON_KEY',
    );
  return { url: parsed.toString().replace(/\/$/, ''), anonKey: anonKey.trim() };
}
