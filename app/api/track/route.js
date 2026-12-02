import { NextResponse } from "next/server";
import { recordLinkEvent, getOutreach } from "@/lib/outreach";
import { getFormSchema } from "@/lib/db";
import { hotelKey } from "@/lib/hotelMatch";
import { HOTEL_KEY_PATTERN } from "@/lib/hotelMatch";
import { checkRateLimit } from "@/lib/rateLimiter";

// A hotel opened its personal link (?h=...) or started the form. Best-effort
// and anonymous: it only moves the calling list's "opened / started" stage,
// never the completion count, so a stray or replayed ping can't fake a
// finished audit.
export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`track:${ip}`, 20)) return NextResponse.json({ ok: false }, { status: 429 });
  const body = await request.json().catch(() => null);
  const key = typeof body?.h === "string" ? body.h : "";
  const event = body?.e === "start" ? "start" : body?.e === "open" ? "open" : null;
  if (!event || !HOTEL_KEY_PATTERN.test(key)) return NextResponse.json({ ok: false }, { status: 400 });
  if (!(await isKnownHotel(key))) return NextResponse.json({ ok: false }, { status: 404 });
  await recordLinkEvent(key, event).catch((err) => console.warn("track failed:", err.message));
  return NextResponse.json({ ok: true });
}

// Only hotels on the list (or added by the team) — a made-up key must not
// create records.
async function isKnownHotel(key) {
  const schema = await getFormSchema();
  for (const s of schema.sections) {
    for (const q of s.questions) {
      if (q.fieldRole === "hotel" && q.options.some((o) => !o.allowFreeText && hotelKey(o.label) === key)) return true;
    }
  }
  return !!(await getOutreach(key));
}
