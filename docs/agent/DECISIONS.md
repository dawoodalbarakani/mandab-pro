# MANDAB Pro — decisions

- 2026-12-26: Monorepo architecture: Next.js + TypeScript web, Expo/React Native + TypeScript mobile, with Drizzle ORM over SQLite and PostgreSQL.
- 2026-12-27: Drizzle ORM is the only database access layer. SQLite is the development default; PostgreSQL is the production default.
- 2026-12-26: Arabic default; English selectable; direction derives from locale (`ar` RTL, `en` LTR).
- 2026-12-26: Online-first; no offline stock writes in the first release.
- 2026-12-26: Hospital is the tenant boundary. All hospital-owned business rows carry `hospital_id`; server-side authorization and composite foreign keys enforce isolation for both dialects.
- 2026-12-27: Database drivers and credentials are server-side only and must never be shipped in browser or mobile bundles.
- 2026-12-26: QR labels carry only opaque lookup identifiers; authorization is still required after scanning.
- 2026-12-26: Posted stock movements and audit history are append-only; corrections use compensating movements/events.
- 2026-12-27: No production database or deployment resource is configured; provisioning requires explicit environment and deployment approval.
