import { NextRequest, NextResponse } from "next/server";
import { isDemoModeEnabled, resolveRequestActor } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getDb, insertAuditLog, readFullState, runTransaction } from "@/lib/sqlite";
import { scopeStateForActor } from "@/lib/state-scope";
import { generateId } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB per asset document

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return cleaned || "document.bin";
}

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const actor = resolveRequestActor(db, req, isDemoModeEnabled() ? "asset_manager" : undefined);
    if (!actor) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }
    if (!hasPermission(actor.role, "asset:edit")) {
      return NextResponse.json(
        { ok: false, error: "Your current role cannot upload asset documents." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const assetIdRaw = formData.get("assetId");
    const file = formData.get("file");
    const assetId = typeof assetIdRaw === "string" ? assetIdRaw.trim() : "";

    if (!assetId || !(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "Asset ID and file are required." }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { ok: false, error: "Allowed file types: PDF, PNG, JPEG, WEBP, TXT." },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "File size must be between 1 byte and 2 MB." },
        { status: 400 }
      );
    }

    const assetExists = db.prepare("SELECT department_id FROM assets WHERE id = ?").get(assetId) as { department_id: string } | undefined;
    if (!assetExists) {
      return NextResponse.json({ ok: false, error: "Asset not found." }, { status: 404 });
    }
    const isDepartmentScopedRole = actor.role === "department_custodian" || actor.role === "biomedical_staff";
    const persistedActor = actor.userId
      ? db.prepare("SELECT department_id FROM users WHERE id = ?").get(actor.userId) as { department_id: string | null } | undefined
      : undefined;
    const actorDepartmentId = persistedActor?.department_id ?? null;
    console.info("[documents:scope-regression]", JSON.stringify({
      actorRole: actor.role,
      actorDepartmentId: actor.departmentId,
      persistedDepartmentId: actorDepartmentId,
      assetDepartmentId: assetExists.department_id,
      assetId,
    }));
    if (
      isDepartmentScopedRole ||
      actor.departmentId !== null ||
      actorDepartmentId !== null
    ) {
      if (!actorDepartmentId || actorDepartmentId !== assetExists.department_id) {
        return NextResponse.json({ ok: false, error: "You can only upload documents for assets in your assigned department." }, { status: 403 });
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const signatureValid =
      (file.type === "application/pdf" && buffer.subarray(0, 5).toString("ascii") === "%PDF-") ||
      (file.type === "image/png" && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (file.type === "image/jpeg" && buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
      (file.type === "image/webp" && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") ||
      file.type === "text/plain";
    if (!signatureValid) {
      return NextResponse.json(
        { ok: false, error: "File content does not match its declared type." },
        { status: 400 }
      );
    }
    const safeName = sanitizeFileName(file.name);
    const id = generateId("DOC");

    runTransaction(db, () => {
      db.prepare(`
        INSERT INTO asset_documents (id, asset_id, file_name, mime_type, size_bytes, content, uploaded_by_en, uploaded_by_ar, uploaded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        assetId,
        safeName,
        file.type,
        buffer.length,
        buffer,
        actor.displayName.en,
        actor.displayName.ar,
        new Date().toISOString()
      );
      insertAuditLog(
        db,
        actor.role,
        "asset.doc_upload",
        "asset",
        assetId,
        `Uploaded document "${safeName}" to ${assetId}.`,
        `رفع المستند "${safeName}" للأصل ${assetId}.`,
        actor.displayName
      );
    });

    return NextResponse.json({ ok: true, state: scopeStateForActor(readFullState(db), actor) });
  } catch (err) {
    console.error("[POST /api/documents]", err);
    return NextResponse.json({ ok: false, error: "Document upload failed." }, { status: 500 });
  }
}
