import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, hashSessionToken } from "@/lib/auth";
import { getDb } from "@/lib/sqlite";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const tokens = new Set([
      extractBearerToken(req),
      req.cookies.get("mandab_session")?.value ?? null,
    ]);
    const activeTokens = [...tokens].filter(
      (token): token is string => typeof token === "string" && /^[a-f0-9]{64}$/i.test(token)
    );
    if (activeTokens.length > 0) {
      const db = getDb();
      for (const token of activeTokens) {
        db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashSessionToken(token));
      }
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set("mandab_session", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (err) {
    console.error("[Auth POST /api/auth/logout]", err);
    return NextResponse.json({ ok: false, error: "Logout failed." }, { status: 500 });
  }
}
