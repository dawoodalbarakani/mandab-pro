import { NextRequest, NextResponse } from 'next/server';
import { resolveDrizzleRequestActor } from '@/lib/auth-drizzle';
import { hasPermission } from '@mandab/domain/legacy';
import { getDatabase } from '@/lib/database';
import { getDb, readFullState } from '@/lib/sqlite';
import { generateId } from '@mandab/domain/legacy';

export const dynamic = 'force-dynamic';

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);
const MAX_BYTES = 2 * 1024 * 1024;

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  return cleaned || 'document.bin';
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const demoRole = formData.get('role');
    const database = await getDatabase();
    const actor = await resolveDrizzleRequestActor(
      req,
      typeof demoRole === 'string' ? demoRole : undefined,
    );
    if (!actor || !hasPermission(actor.role, 'asset:edit')) {
      return NextResponse.json(
        { ok: false, error: 'Your current role cannot upload asset documents.' },
        { status: 403 },
      );
    }

    const assetIdRaw = formData.get('assetId');
    const file = formData.get('file');
    const assetId = typeof assetIdRaw === 'string' ? assetIdRaw.trim() : '';
    if (!assetId || !(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'Asset ID and file are required.' }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json({ ok: false, error: 'Allowed file types: PDF, PNG, JPEG, WEBP, TXT.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: 'File size must be between 1 byte and 2 MB.' }, { status: 400 });
    }
    if (!(await database.legacyDocuments.assetExists(assetId))) {
      return NextResponse.json({ ok: false, error: 'Asset not found.' }, { status: 404 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const safeName = sanitizeFileName(file.name);
    await database.legacyDocuments.create({
      id: generateId('DOC'),
      assetId,
      fileName: safeName,
      mimeType: file.type,
      sizeBytes: buffer.length,
      content: buffer,
      actor,
      uploadedAt: new Date().toISOString(),
    });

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
    console.error('[POST /api/documents]', err);
    return NextResponse.json({ ok: false, error: 'Document upload failed.' }, { status: 500 });
  }
}
