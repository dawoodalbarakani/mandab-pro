import { NextRequest, NextResponse } from 'next/server';
import { resolveDrizzleRequestActor } from '@/lib/auth-drizzle';
import { hasPermission } from '@mandab/domain/legacy';
import { getDatabase } from '@/lib/database';
import { getDb, readFullState } from '@/lib/sqlite';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const database = await getDatabase();
    const row = await database.legacyDocuments.find(id);
    if (!row) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

    const safeName = row.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    return new NextResponse(Buffer.from(row.content), {
      status: 200,
      headers: {
        'Content-Type': row.mimeType,
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/documents/[id]]', err);
    return NextResponse.json({ error: 'Failed to read document.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const demoRole = req.nextUrl.searchParams.get('role') ?? undefined;
    const database = await getDatabase();
    const actor = await resolveDrizzleRequestActor(req, demoRole);
    if (!actor || !hasPermission(actor.role, 'asset:edit')) {
      return NextResponse.json({ ok: false, error: 'Permission denied.' }, { status: 403 });
    }

    const row = await database.legacyDocuments.remove(id, actor, new Date().toISOString());
    if (!row) return NextResponse.json({ ok: false, error: 'Document not found.' }, { status: 404 });

    const state = readFullState(getDb());
    state.assetDocuments = (await database.legacyDocuments.list()).map((row: any) => ({
      id: row.id,
      assetId: row.assetId,
      fileName: row.fileName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      uploadedBy: { en: row.uploadedByEn, ar: row.uploadedByAr },
      uploadedAt: row.uploadedAt,
    }));
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    console.error('[DELETE /api/documents/[id]]', err);
    return NextResponse.json({ ok: false, error: 'Failed to delete document.' }, { status: 500 });
  }
}
