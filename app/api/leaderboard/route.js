import { NextResponse } from "next/server";
import { buildPublicLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

// Short in-process cache: the landing page polls this, so many open
// visitors share one database read every 30 seconds.
let cache = { at: 0, data: null };

export async function GET() {
  try {
    if (!cache.data || Date.now() - cache.at > 30_000) cache = { at: Date.now(), data: await buildPublicLeaderboard() };
    return NextResponse.json(cache.data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("leaderboard", e);
    return NextResponse.json({ rows: [], totals: { properties: 0, aeds: 0, certificates: 0 }, error: true }, { status: 200 });
  }
}
