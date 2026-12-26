import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, hashSessionToken } from "@/lib/auth";
import { getDb } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const token = extractBearerToken(req);
    if (token) {
      const db = getDb();
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashSessionToken(token));
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[Auth POST /api/auth/logout]", err);
    return NextResponse.json({ ok: false, error: "Logout failed." }, { status: 500 });
  }
}
