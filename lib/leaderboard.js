// Public, live leaderboard for the landing page: properties that completed
// the audit, ranked by PREPARED readiness. Only the hotel name, city, AED
// count, PREPARED score and a readiness band are exposed. Ranked best first.
import { listSubmissionsFull, getFormSchema } from "./db";
import { expandUnitQuestions, scoreSubmission, extractIdentity, getAedModelSequence } from "./genericScoring";
import { hotelKey } from "./hotelMatch";
import { HOTEL_CITY } from "./hotelCities";
import { DEFAULT_CAMPAIGN_END } from "./campaign";
import { HOTELS, OBEROI_HOTELS, chainOf } from "./hotels";

const TEST_NAME = /\b(test|testing|demo|sample|your hotel|think ?health|thcas|dummy|asdf)\b/i;
export function bandOf(pct) {
  if (pct == null) return { id: "complete", label: "Audit complete" };
  if (pct >= 80) return { id: "ready", label: "Response-ready" };
  if (pct >= 60) return { id: "track", label: "On track" };
  return { id: "complete", label: "Improving" };
}

export async function buildPublicLeaderboard(chain = "marriott") {
  const [schema, submissions] = await Promise.all([getFormSchema(), listSubmissionsFull()]);
  const byHotel = new Map();
  let aeds = 0;
  let certificates = 0;
  for (const sub of submissions) {
    const answers = sub.answers || {};
    const subSchema = expandUnitQuestions(schema, answers);
    const id = extractIdentity(subSchema, answers);
    const name = (id.hotel || sub.hotel || "").toString().trim();
    if (!name || TEST_NAME.test(name)) continue;
    if (chainOf(name) !== chain) continue; // each group sees only its own hotels
    const scored = scoreSubmission(subSchema, answers);
    const pct = scored.prepared.max > 0 ? Math.round((scored.prepared.points / scored.prepared.max) * 100) : null;
    const units = id.hasAED === "yes" ? getAedModelSequence(subSchema, answers).length : 0;
    const key = hotelKey(name) || name.toLowerCase();
    const cur = byHotel.get(key);
    const at = sub.created_at || null;
    if (!cur) {
      byHotel.set(key, { hotel: name, city: HOTEL_CITY[name] || id.city || null, pct, aeds: units, at, cert: !!scored.qualifiesForCertificate });
    } else {
      // keep the best score and the latest audit per property
      if ((pct ?? -1) > (cur.pct ?? -1)) { cur.pct = pct; cur.aeds = units; }
      if (at && (!cur.at || at > cur.at)) cur.at = at;
      cur.cert = cur.cert || !!scored.qualifiesForCertificate;
    }
  }
  const rows = [...byHotel.values()]
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || String(b.at).localeCompare(String(a.at)))
    .map((r, i) => {
      aeds += r.aeds;
      if (r.cert) certificates++;
      const band = bandOf(r.pct);
      return { rank: i + 1, hotel: r.hotel, city: r.city, aeds: r.aeds, at: r.at, band: band.id, bandLabel: band.label, pct: r.pct };
    });
  const endsOn = /^\d{4}-\d{2}-\d{2}$/.test(process.env.CAMPAIGN_END_DATE || "") ? process.env.CAMPAIGN_END_DATE : DEFAULT_CAMPAIGN_END;
  // Real counts only: Marriott rounded down ("150+"), Oberoi exact (26).
  const invitedText = chain === "oberoi" ? String(OBEROI_HOTELS.length) : `${Math.floor(HOTELS.filter((h) => h !== "Other").length / 10) * 10}+`;
  const invitedWhat = chain === "oberoi" ? "Oberoi & Trident hotels invited" : "premium hotels in the campaign";
  return { rows: rows.slice(0, 10), totals: { properties: rows.length, aeds, certificates, invitedText, invitedWhat, endsOn }, updatedAt: new Date().toISOString() };
}
