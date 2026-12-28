import { eq } from 'drizzle-orm';

type Actor = { role: string; displayName: { en: string; ar: string } };
type DocumentInput = {
  id: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  content: Uint8Array;
  actor: Actor;
  uploadedAt: string;
};

export function createLegacyDocumentRepository(db: any, schema: any, dialect: 'sqlite' | 'postgresql') {
  const documents = schema.legacyAssetDocuments;
  const assets = schema.legacyAssets;
  const auditLogs = schema.legacyAuditLogs;

  async function find(id: string) {
    const query = db.select().from(documents).where(eq(documents.id, id)).limit(1);
    return dialect === 'sqlite' ? query.get() : (await query)[0];
  }

  async function assetExists(assetId: string): Promise<boolean> {
    const query = db.select({ id: assets.id }).from(assets).where(eq(assets.id, assetId)).limit(1);
    return dialect === 'sqlite' ? Boolean(query.get()) : (await query).length > 0;
  }

  async function list() {
    return db.select({
      id: documents.id,
      assetId: documents.assetId,
      fileName: documents.fileName,
      mimeType: documents.mimeType,
      sizeBytes: documents.sizeBytes,
      uploadedByEn: documents.uploadedByEn,
      uploadedByAr: documents.uploadedByAr,
      uploadedAt: documents.uploadedAt,
    }).from(documents);
  }

  async function create(input: DocumentInput) {
    const audit = {
      id: `AUD-${input.id}`,
      timestamp: input.uploadedAt,
      actorNameEn: input.actor.displayName.en,
      actorNameAr: input.actor.displayName.ar,
      actorRole: input.actor.role,
      action: 'asset.doc_upload',
      entityType: 'asset',
      entityId: input.assetId,
      summaryEn: `Uploaded document "${input.fileName}" to ${input.assetId}.`,
      summaryAr: `رفع المستند "${input.fileName}" للأصل ${input.assetId}.`,
    };
    const values = {
      id: input.id,
      assetId: input.assetId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      content: input.content,
      uploadedByEn: input.actor.displayName.en,
      uploadedByAr: input.actor.displayName.ar,
      uploadedAt: input.uploadedAt,
    };
    if (dialect === 'sqlite') {
      db.transaction((tx: any) => {
        tx.insert(documents).values(values).run();
        tx.insert(auditLogs).values(audit).run();
      })();
      return;
    }
    await db.transaction(async (tx: any) => {
      await tx.insert(documents).values(values);
      await tx.insert(auditLogs).values(audit);
    });
  }

  async function remove(id: string, actor: Actor, timestamp: string) {
    if (dialect === 'sqlite') {
      return db.transaction((tx: any) => {
        const row = tx.select().from(documents).where(eq(documents.id, id)).limit(1).get();
        if (!row) return null;
        tx.delete(documents).where(eq(documents.id, id)).run();
        tx.insert(auditLogs).values({
          id: `AUD-DEL-${id}`,
          timestamp,
          actorNameEn: actor.displayName.en,
          actorNameAr: actor.displayName.ar,
          actorRole: actor.role,
          action: 'asset.doc_delete',
          entityType: 'asset',
          entityId: row.assetId,
          summaryEn: `Deleted document "${row.fileName}" from ${row.assetId}.`,
          summaryAr: `حذف المستند "${row.fileName}" من الأصل ${row.assetId}.`,
        }).run();
        return row;
      })();
    }
    return db.transaction(async (tx: any) => {
      const row = (await tx.select().from(documents).where(eq(documents.id, id)).limit(1))[0];
      if (!row) return null;
      await tx.delete(documents).where(eq(documents.id, id));
      await tx.insert(auditLogs).values({
        id: `AUD-DEL-${id}`,
        timestamp,
        actorNameEn: actor.displayName.en,
        actorNameAr: actor.displayName.ar,
        actorRole: actor.role,
        action: 'asset.doc_delete',
        entityType: 'asset',
        entityId: row.assetId,
        summaryEn: `Deleted document "${row.fileName}" from ${row.assetId}.`,
        summaryAr: `حذف المستند "${row.fileName}" من الأصل ${row.assetId}.`,
      });
      return row;
    });
  }

  return { assetExists, find, list, create, remove };
}
