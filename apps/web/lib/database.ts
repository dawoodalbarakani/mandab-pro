import { createDatabase } from '@mandab/db';

type MandabDatabase = Awaited<ReturnType<typeof createDatabase>>;

const globalForDatabase = globalThis as typeof globalThis & {
  __mandabDatabasePromise?: Promise<MandabDatabase>;
};

export function getDatabase(): Promise<MandabDatabase> {
  if (!globalForDatabase.__mandabDatabasePromise) {
    globalForDatabase.__mandabDatabasePromise = createDatabase().catch((error) => {
      globalForDatabase.__mandabDatabasePromise = undefined;
      throw error;
    });
  }
  return globalForDatabase.__mandabDatabasePromise;
}
