import { and, eq, sql } from 'drizzle-orm';

// Schema is injected so the same repository contract works with both Drizzle dialects.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createLegacyAuthRepository(db: any, schema: any) {
  return {
    async countUsers(): Promise<number> {
      const [result] = await db.select({ value: sql<number>`count(*)` }).from(schema.legacyUsers);
      return Number(result?.value ?? 0);
    },

    async createInitialAdmin(input: {
      id: string;
      username: string;
      passwordHash: string;
      displayNameEn: string;
      displayNameAr: string;
      createdAt: string;
      auditId: string;
    }) {
      // better-sqlite3 and node-postgres expose different transaction client types.
      // better-sqlite3 and node-postgres expose different transaction client types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return db.transaction(async (tx: any) => {
        const [count] = await tx.select({ value: sql<number>`count(*)` }).from(schema.legacyUsers);
        if (Number(count?.value ?? 0) > 0) throw new Error('ALREADY_INITIALIZED');
        await tx.insert(schema.legacyUsers).values({
          id: input.id,
          username: input.username,
          passwordHash: input.passwordHash,
          displayNameEn: input.displayNameEn,
          displayNameAr: input.displayNameAr,
          role: 'system_admin',
          departmentId: null,
          active: 1,
          createdAt: input.createdAt,
        });
        await tx.insert(schema.legacyAuditLogs).values({
          id: input.auditId,
          timestamp: input.createdAt,
          actorNameEn: input.displayNameEn,
          actorNameAr: input.displayNameAr,
          actorRole: 'system_admin',
          action: 'admin.user_create',
          entityType: 'user',
          entityId: input.id,
          summaryEn: `Created initial System Administrator account (${input.username}).`,
          summaryAr: `إنشاء حساب مدير النظام الأول (${input.username}).`,
        });
      });
    },

    async createUser(input: {
      id: string;
      username: string;
      passwordHash: string;
      displayNameEn: string;
      displayNameAr: string;
      role: string;
      departmentId: string | null;
      createdAt: string;
      auditId: string;
      actorRole: string;
      actorNameEn: string;
      actorNameAr: string;
    }) {
      // better-sqlite3 and node-postgres expose different transaction client types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return db.transaction(async (tx: any) => {
        const [existing] = await tx
          .select({ id: schema.legacyUsers.id })
          .from(schema.legacyUsers)
          .where(eq(schema.legacyUsers.username, input.username))
          .limit(1);
        if (existing) throw new Error('USERNAME_TAKEN');
        await tx.insert(schema.legacyUsers).values({
          id: input.id,
          username: input.username,
          passwordHash: input.passwordHash,
          displayNameEn: input.displayNameEn,
          displayNameAr: input.displayNameAr,
          role: input.role,
          departmentId: input.departmentId,
          active: 1,
          createdAt: input.createdAt,
        });
        await tx.insert(schema.legacyAuditLogs).values({
          id: input.auditId,
          timestamp: input.createdAt,
          actorNameEn: input.actorNameEn,
          actorNameAr: input.actorNameAr,
          actorRole: input.actorRole,
          action: 'admin.user_create',
          entityType: 'user',
          entityId: input.id,
          summaryEn: `Created user account ${input.username} (${input.role}).`,
          summaryAr: `إنشاء حساب المستخدم ${input.username} (${input.role}).`,
        });
      });
    },

    async findUserByUsername(username: string) {
      const [user] = await db
        .select()
        .from(schema.legacyUsers)
        .where(eq(schema.legacyUsers.username, username))
        .limit(1);
      return user ?? null;
    },

    async findSessionUser(tokenHash: string, now = new Date().toISOString()) {
      const [user] = await db
        .select({
          id: schema.legacyUsers.id,
          username: schema.legacyUsers.username,
          displayNameEn: schema.legacyUsers.displayNameEn,
          displayNameAr: schema.legacyUsers.displayNameAr,
          role: schema.legacyUsers.role,
          departmentId: schema.legacyUsers.departmentId,
          active: schema.legacyUsers.active,
          createdAt: schema.legacyUsers.createdAt,
          expiresAt: schema.legacySessions.expiresAt,
        })
        .from(schema.legacySessions)
        .innerJoin(schema.legacyUsers, eq(schema.legacyUsers.id, schema.legacySessions.userId))
        .where(
          and(eq(schema.legacySessions.tokenHash, tokenHash), eq(schema.legacyUsers.active, 1)),
        )
        .limit(1);
      if (!user) return null;
      const expiresAt = new Date(user.expiresAt).getTime();
      if (!Number.isFinite(expiresAt) || expiresAt <= new Date(now).getTime()) {
        await db
          .delete(schema.legacySessions)
          .where(eq(schema.legacySessions.tokenHash, tokenHash));
        return null;
      }
      return {
        id: user.id,
        username: user.username,
        displayNameEn: user.displayNameEn,
        displayNameAr: user.displayNameAr,
        role: user.role,
        departmentId: user.departmentId,
        active: user.active,
        createdAt: user.createdAt,
      };
    },

    async createSession(input: { tokenHash: string; userId: string; expiresAt: string }) {
      await db.insert(schema.legacySessions).values(input);
    },

    async deleteSession(tokenHash: string) {
      await db.delete(schema.legacySessions).where(eq(schema.legacySessions.tokenHash, tokenHash));
    },
  };
}
