import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, getUserByToken, isDemoModeEnabled } from "@/lib/auth";
import { getDb } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const countRow = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
    const token = extractBearerToken(req);
    const user = getUserByToken(db, token);
    return NextResponse.json({
      hasUsers: countRow.cnt > 0,
      demoModeEnabled: isDemoModeEnabled(),
      user,
    });
  } catch (err) {
    console.error("[Auth GET /api/auth/me]", err);
    return NextResponse.json({ error: "Failed to check authentication status." }, { status: 500 });
  }
}
