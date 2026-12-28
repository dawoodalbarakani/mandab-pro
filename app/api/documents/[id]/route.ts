import { NextRequest, NextResponse } from "next/server";
import { isDemoModeEnabled, resolveRequestActor } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getDb, insertAuditLog, readFullState, runTransaction } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const db = getDb();
    const actor = resolveRequestActor(db, req, isDemoModeEnabled() ? "asset_manager" : undefined);
    if (!actor) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const row = db
      .prepare("SELECT file_name, mime_type, content FROM asset_documents WHERE id = ?")
      .get(id) as { file_name: string; mime_type: string; content: Uint8Array } | undefined;

    if (!row) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const safeName = row.file_name.replace(/[^a-zA-Z0-9._-]/g, "_");
    return new NextResponse(Buffer.from(row.content), {
      status: 200,
      headers: {
        "Content-Type": row.mime_type,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch (err) {
    console.error("[GET /api/documents/[id]]", err);
    return NextResponse.json({ error: "Failed to read document." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const demoRole = req.nextUrl.searchParams.get("role") ?? undefined;
    const db = getDb();
    const actor = resolveRequestActor(db, req, demoRole);
    if (!actor) {
      return NextResponse.json({ ok: false, error: "Authentication required. Please sign in." }, { status: 401 });
    }
    if (!hasPermission(actor.role, "asset:edit")) {
      return NextResponse.json({ ok: false, error: "Permission denied." }, { status: 403 });
    }

    runTransaction(db, () => {
      const row = db
        .prepare("SELECT asset_id, file_name FROM asset_documents WHERE id = ?")
        .get(id) as { asset_id: string; file_name: string } | undefined;
      if (!row) throw new Error("NOT_FOUND");
      db.prepare("DELETE FROM asset_documents WHERE id = ?").run(id);
      insertAuditLog(
        db,
        actor.role,
        "asset.doc_delete",
        "asset",
        row.asset_id,
        `Deleted document "${row.file_name}" from ${row.asset_id}.`,
        `حذف المستند "${row.file_name}" من الأصل ${row.asset_id}.`,
        actor.displayName
      );
    });

    return NextResponse.json({ ok: true, state: readFullState(db) });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ ok: false, error: "Document not found." }, { status: 404 });
    }
    console.error("[DELETE /api/documents/[id]]", err);
    return NextResponse.json({ ok: false, error: "Failed to delete document." }, { status: 500 });
  }
}
