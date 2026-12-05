import { NextResponse } from "next/server";
import sharp from "sharp";
import { getSubmission, getFormSchema } from "@/lib/db";
import { campaignPosterData } from "@/lib/campaignPoster";
import { renderCampaignPoster } from "@/lib/posterImage";

// The LinkedIn campaign poster for one report, as a 2400×1350 PNG.
// Built on demand from the report's own data, so it always matches the
// current report: the score, the name and the certificate are never stored
// separately. Holds no phone or email, so it's safe as a public image
// (LinkedIn's link preview fetches it without signing in).
//
// ?preview=1 returns a light 1200×675 JPEG of the same render for on-screen
// previews and the email; ?download=1 saves the full PNG.

// Rendering takes a second or two, so recent posters are kept in memory,
// keyed by everything drawn on them: any change to the report is a new key.
const cache = new Map();
const CACHE_MAX = 40;
const CACHE_MS = 30 * 60 * 1000;
async function posterPng(data) {
  const key = JSON.stringify(data);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.png;
  const png = await renderCampaignPoster(data);
  cache.set(key, { png, at: Date.now() });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return png;
}

export async function GET(request, { params }) {
  const { id } = await params;
  const submission = await getSubmission(id);
  if (!submission) return NextResponse.json({ error: "Report not found" }, { status: 404 });

  const data = campaignPosterData(submission, await getFormSchema());
  const png = await posterPng(data);
  const q = request.nextUrl.searchParams;

  if (q.get("preview")) {
    const jpg = await sharp(png).resize({ width: 1200 }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    return new NextResponse(jpg, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300" } });
  }

  const slug = (data.hotel || "aed-readiness").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return new NextResponse(png, {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `${q.get("download") ? "attachment" : "inline"}; filename="aed-readiness-${slug}.png"`,
      // Short cache: a corrected report shows on the poster within minutes,
      // and "Regenerate" adds a fresh query string to skip it entirely.
      "Cache-Control": "public, max-age=300",
    },
  });
}
