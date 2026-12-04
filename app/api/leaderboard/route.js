import { NextResponse } from "next/server";
import { buildPublicLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

// Short in-process cache: the landing page polls this, so many open
// visitors share one database read every 30 seconds.
const cache = new Map(); // chain -> { at, data }

export async function GET(request) {
  try {
    const chain = new URL(request.url).searchParams.get("chain") === "oberoi" ? "oberoi" : "marriott";
    let c = cache.get(chain);
    if (!c || Date.now() - c.at > 30_000) cache.set(chain, (c = { at: Date.now(), data: await buildPublicLeaderboard(chain) }));
    return NextResponse.json(c.data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("leaderboard", e);
    return NextResponse.json({ rows: [], totals: { properties: 0, aeds: 0, certificates: 0 }, error: true }, { status: 200 });
  }
}
