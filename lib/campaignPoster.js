import { scoreSubmission, expandUnitQuestions } from "@/lib/genericScoring";
import { formatCertificateNumber } from "@/lib/certificateNumber";
import { HOTEL_CITY } from "@/lib/hotelCities";

// Everything the LinkedIn campaign poster shows, taken from one submission.
// Kept apart from the drawing code (lib/posterImage.js) so the numbers on the
// poster always come from the same place the report gets them.
//
// Only public-safe fields: no phone, no email.

// Same rule as the report's hero ring and the leaderboard: the PREPARED
// percentage, falling back to the overall percentage when a form has no
// PREPARED sections. No AED on site means no score at all.
function readinessScore(scored, hasAED) {
  if (!hasAED) return null;
  const pct = (p, m) => (m > 0 ? Math.round((p / m) * 100) : 0);
  return scored.prepared.max > 0 ? pct(scored.prepared.points, scored.prepared.max) : pct(scored.total.points, scored.total.max);
}

const sameCity = (a, b) => {
  const n = (s) => String(s || "").toLowerCase().replace(/bangalore/g, "bengaluru").replace(/gurgaon/g, "gurugram");
  return n(a).includes(n(b));
};

export function campaignPosterData(submission, rawSchema) {
  const schema = expandUnitQuestions(rawSchema, submission.answers);
  const scored = scoreSubmission(schema, submission.answers);
  const hasAED = submission.has_aed !== "no";
  const assessedAt = new Date(submission.created_at);

  const hotel = String(submission.hotel || "").trim();
  const city = HOTEL_CITY[hotel] || null;
  const hasCertificate = Boolean(scored.qualifiesForCertificate && submission.certificate_number);

  return {
    id: submission.id || submission._id,
    name: `${submission.first_name || ""} ${submission.last_name || ""}`.replace(/\s+/g, " ").trim(),
    role: null, // the audit form doesn't ask for a designation
    hotel,
    // Shown after the hotel name only when the name doesn't already say it.
    city: city && !sameCity(hotel, city) ? city : null,
    score: readinessScore(scored, hasAED),
    assessedAt,
    year: Number(assessedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" })),
    certificate: hasCertificate
      ? { number: formatCertificateNumber(assessedAt, submission.certificate_number), seq: submission.certificate_number }
      : null,
    smartx: submission.prize === "aedsmartx",
  };
}
