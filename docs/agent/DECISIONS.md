# MANDAB Pro — decisions

- 2026-12-26: Monorepo architecture: Next.js + TypeScript web, Expo/React Native + TypeScript mobile, Supabase PostgreSQL/Auth/Storage.
- 2026-12-26: Arabic default; English selectable; direction derives from locale (`ar` RTL, `en` LTR).
- 2026-12-26: Online-first; no offline stock writes in the first release.
- 2026-12-26: Hospital is the tenant boundary. All hospital-owned business rows carry `hospital_id`; RLS and composite foreign keys enforce isolation.
- 2026-12-26: Never expose a Supabase service-role/secret key in browser or mobile bundles.
- 2026-12-26: QR labels carry only opaque lookup identifiers; authorization is still required after scanning.
- 2026-12-26: Posted stock movements and audit history are append-only; corrections use compensating movements/events.
- 2026-12-26: Local Supabase CLI project ID is `mandab-pro-local` to avoid collisions with other local workspaces. Hosted project creation/deployment is not authorized or configured.
