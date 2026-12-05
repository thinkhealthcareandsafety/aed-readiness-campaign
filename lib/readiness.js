import { stateOf } from "@/lib/cityState";

// How complete a hotel's contact details are, 0–100. A phone number is what
// lets the team actually reach the hotel, so it carries most of the weight.
export const CONTACT_WEIGHTS = { phone: 60, name: 20, email: 20 };

export function contactPoints(row) {
  const c = row?.contact || {};
  return (c.phone ? CONTACT_WEIGHTS.phone : 0) + (c.name ? CONTACT_WEIGHTS.name : 0) + (c.email ? CONTACT_WEIGHTS.email : 0);
}

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

function tally(rows) {
  let done = 0, withPhone = 0, points = 0;
  for (const r of rows) {
    if (r.stage === "completed") done++;
    if (r.contact?.phone) withPhone++;
    points += contactPoints(r);
  }
  const total = rows.length;
  return {
    total,
    done,
    donePct: pct(done, total),
    withPhone,
    missingPhone: total - withPhone,
    contactPct: total ? Math.round(points / total) : 0,
  };
}

// Overall figures plus one entry per state (biggest first, "Other" last).
export function readinessByState(rows) {
  const groups = new Map();
  for (const r of rows) {
    const s = stateOf(r.city);
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s).push(r);
  }
  const states = [...groups.entries()]
    .map(([state, list]) => ({ state, ...tally(list) }))
    .sort((a, b) => (a.state === "Other") - (b.state === "Other") || b.total - a.total || a.state.localeCompare(b.state));
  return { overall: tally(rows), states };
}
