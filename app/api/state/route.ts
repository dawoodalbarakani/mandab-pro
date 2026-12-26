import { NextResponse } from "next/server";
import { getDb, readFullState } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const state = readFullState(db);
    return NextResponse.json({ state });
  } catch (err) {
    console.error("[SQLite GET /api/state]", err);
    return NextResponse.json(
      { error: "Failed to load database state." },
      { status: 500 }
    );
  }
}
