// What a completed audit tells the sales team: how many AEDs the hotel has,
// which models, and when each unit's pads and battery run out. Read straight
// from the answers by field role (the same roles the wizard and the AI scan
// use), so it keeps working when question wording changes in the builder.
import { expandUnitQuestions, getAedModelSequence, getModelLabelMap } from "./genericScoring";

// Within this many days counts as "due soon" — the same 90-day window AED
// SmartX's expiry alerts and renewal leads use.
export const DUE_SOON_DAYS = 90;

const DAY_MS = 86_400_000;

function istToday(now = new Date()) {
  // Hotels and the team are in India: "today" is the IST calendar day.
  const ist = new Date(now.getTime() + 5.5 * 3_600_000);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}

export function daysUntil(isoDate, now = new Date()) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(isoDate || ""));
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2];
  // A month-only date is good through the month's last day.
  const end = m[3] ? Date.UTC(y, mo - 1, +m[3]) : Date.UTC(y, mo, 0);
  if (!Number.isFinite(end)) return null;
  return Math.round((end - istToday(now)) / DAY_MS);
}

export function expiryState(isoDate, now = new Date()) {
  const days = daysUntil(isoDate, now);
  if (days == null) return null;
  if (days < 0) return "expired";
  if (days <= DUE_SOON_DAYS) return "due";
  return "ok";
}

function answersByRole(schema, answers) {
  const out = {};
  for (const s of schema.sections) {
    for (const q of s.questions) {
      if (q.fieldRole) out[q.fieldRole] = answers[q.id];
    }
  }
  return out;
}

const unitRole = (base, unit) => (unit === 1 && base === "serial_number" ? "serial_number_1" : `${base}_${unit}`);

// baseSchema: getFormSchema(); answers: a submission's answers.
export function fleetFromAnswers(baseSchema, answers, now = new Date()) {
  const schema = expandUnitQuestions(baseSchema, answers);
  const byRole = answersByRole(schema, answers);
  const hasAED = byRole.has_aed_gate?.value === "yes";
  const modelLabels = getModelLabelMap(schema);
  const sequence = hasAED ? getAedModelSequence(schema, answers) : [];

  const units = sequence.map((model, i) => {
    const unit = i + 1;
    const batteryExpiry = byRole[unitRole("battery_expiry_date", unit)] || null;
    const padsExpiry = byRole[unitRole("pads_expiry_date", unit)] || null;
    const readiness = byRole[unitRole("readiness_indicator", unit)]?.value || null;
    return {
      unit,
      model: modelLabels[model] || model || null,
      serial: (byRole[unitRole("serial_number", unit)] || "").toString().trim() || null,
      batteryExpiry: typeof batteryExpiry === "string" ? batteryExpiry : null,
      padsExpiry: typeof padsExpiry === "string" ? padsExpiry : null,
      batteryState: expiryState(batteryExpiry, now),
      padsState: expiryState(padsExpiry, now),
      readiness,
    };
  });

  return { hasAED, aedCount: units.length, units, needs: needsOf(units) };
}

// Counts the sales team acts on, from either source (an audit or SmartX).
export function needsOf(units) {
  const n = { padsExpired: 0, padsDue: 0, batteryExpired: 0, batteryDue: 0 };
  for (const u of units) {
    if (u.padsState === "expired") n.padsExpired++;
    else if (u.padsState === "due") n.padsDue++;
    if (u.batteryState === "expired") n.batteryExpired++;
    else if (u.batteryState === "due") n.batteryDue++;
  }
  n.total = n.padsExpired + n.padsDue + n.batteryExpired + n.batteryDue;
  return n;
}

// Short labels for chips, most urgent first.
export function needLabels(needs) {
  if (!needs) return [];
  const out = [];
  if (needs.padsExpired) out.push({ tone: "bad", text: `${needs.padsExpired} pad set${needs.padsExpired > 1 ? "s" : ""} expired` });
  if (needs.batteryExpired) out.push({ tone: "bad", text: `${needs.batteryExpired} batter${needs.batteryExpired > 1 ? "ies" : "y"} expired` });
  if (needs.padsDue) out.push({ tone: "warn", text: `${needs.padsDue} pad set${needs.padsDue > 1 ? "s" : ""} due ≤90d` });
  if (needs.batteryDue) out.push({ tone: "warn", text: `${needs.batteryDue} batter${needs.batteryDue > 1 ? "ies" : "y"} due ≤90d` });
  return out;
}
