import { describe, expect, it } from 'vitest';
import { getPublicEnv } from './env';

describe('getPublicEnv', () => {
  it('rejects a missing URL', () =>
    expect(() => getPublicEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public' })).toThrow(
      'NEXT_PUBLIC_SUPABASE_URL',
    ));
  it('rejects a malformed URL', () =>
    expect(() =>
      getPublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'not a url',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public',
      }),
    ).toThrow('valid URL'));
  it('rejects a missing anon key', () =>
    expect(() => getPublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://db.example.com' })).toThrow(
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    ));
  it('accepts HTTPS and local HTTP while never returning service credentials', () => {
    expect(
      getPublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://db.example.com',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public',
        SUPABASE_SERVICE_ROLE_KEY: 'must-not-leak',
      }),
    ).toEqual({ url: 'https://db.example.com', anonKey: 'public' });
    expect(
      getPublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public',
      }).url,
    ).toBe('http://localhost:54321');
  });
});
