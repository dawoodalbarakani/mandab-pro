import { NextRequest, NextResponse } from "next/server";
import { isDemoModeEnabled, resolveRequestActor } from "@/lib/auth";
import { getDb, readFullState } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const actor = resolveRequestActor(db, req, isDemoModeEnabled() ? "system_admin" : undefined);
    if (!actor) {
      return NextResponse.json(
        { ok: false, error: "Authentication required. Please sign in." },
        { status: 401 }
      );
    }

    const state = readFullState(db);
    return NextResponse.json({ state }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[SQLite GET /api/state]", err);
    return NextResponse.json(
      { error: "Failed to load database state." },
      { status: 500 }
    );
  }
}
