// Campaign-wide settings and the calling team's vocabulary. Shared by the
// server (validation) and the admin board (labels, colours, quick actions),
// so it must stay free of server-only imports.

// The push to get every hotel's audit in. Override with CAMPAIGN_END_DATE
// (YYYY-MM-DD) without a code change.
export const DEFAULT_CAMPAIGN_END = "2026-12-12";

// What happened on the last touch. "Form completed" is never set by hand —
// it comes from a real submission, so the count can't be inflated.
export const OUTREACH_STATUSES = [
  { id: "not_contacted", label: "Not contacted", tone: "muted" },
  { id: "link_sent", label: "Link sent", tone: "info", followUpDays: 2 },
  { id: "call_not_picked", label: "Call not picked", tone: "warn", followUpDays: 1, isCall: true },
  { id: "busy_call_back", label: "Busy — call back", tone: "warn", followUpDays: 1, isCall: true },
  { id: "follow_up_done", label: "Follow-up done", tone: "info", followUpDays: 2, isCall: true },
  { id: "promised", label: "Promised to fill", tone: "good", followUpDays: 1, isCall: true },
  { id: "interested", label: "Interested — send quote", tone: "good", followUpDays: 2, isCall: true },
  { id: "not_interested", label: "Not interested", tone: "bad", isCall: true, closes: true },
  { id: "wrong_number", label: "Wrong / no number", tone: "bad", isCall: true },
];

export const STATUS_BY_ID = Object.fromEntries(OUTREACH_STATUSES.map((s) => [s.id, s]));

export const NOTE_MAX = 1000;
export const HISTORY_KEPT = 100;

// Today in India as YYYY-MM-DD.
export function istDate(now = new Date()) {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

// The number WhatsApp and the dialler need: digits only, India's code added
// to a bare 10-digit mobile.
export function phoneDigits(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("0") && d.length === 11) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

export function personalLink(baseUrl, key) {
  return `${String(baseUrl || "").replace(/\/$/, "")}/?h=${encodeURIComponent(key)}`;
}

export function inviteMessage({ hotel, contactName, caller, link }) {
  const hello = contactName ? `Hello ${contactName.split(" ")[0]},` : "Hello,";
  const from = caller ? `this is ${caller} from Think Health.` : "this is Think Health.";
  return (
    `${hello} ${from}\n\n` +
    `We're running a free AED Readiness Check for ${hotel}. It takes about 5 minutes on your phone: ` +
    `check the AED's pads, battery and status light, and you get an instant readiness report ` +
    `plus a free maintenance gift.\n\n` +
    `Your hotel's link: ${link}\n\nThank you!`
  );
}

export function reminderMessage({ hotel, contactName, link }) {
  const hello = contactName ? `Hi ${contactName.split(" ")[0]},` : "Hi,";
  return (
    `${hello} a gentle reminder about the free AED Readiness Check for ${hotel} — ` +
    `it takes about 5 minutes and your progress saves as you go.\n\n${link}\n\n— Think Health`
  );
}
