import { defineConfig, globalIgnores } from 'eslint/config';
import { FlatCompat } from '@eslint/eslintrc';
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
export default defineConfig([
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
  globalIgnores([
    '**/node_modules/**',
    '**/.next/**',
    '**/dist/**',
    '**/coverage/**',
    '**/.expo/**',
    '**/next-env.d.ts',
  ]),
]);
