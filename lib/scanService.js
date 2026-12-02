// The AED inspection platform's analysis engine (inspector.aedsmartx.com),
// running as the `aed-scan-service` microservice that AED SmartX already
// uses. Photo checks go there first, so the campaign reads labels exactly
// the way the platform does — same prompts, same safety rules, the second
// model's independent read of every date, and the paid Gemini key — instead
// of through this app's own copy of the rules, which drifts.
//
// Optional and fail-safe: with CV_SERVICE_URL / CV_SERVICE_TOKEN unset, or
// when the service errors or is unreachable, the caller falls back to this
// app's own engine (lib/inspectionGemini.js).

// Campaign checklist ids -> the service's ids.
const ITEM_IDS = {
  pads_expiry_date: "pads_expiry",
  battery_expiry_date: "battery_expiry",
  battery_attached: "battery_attached",
  pads_connected: "pads_connected",
};

// The form's AED model values -> the service's device-profile ids. Models
// with no profile there go without one (brand-neutral guidance).
const PROFILE_IDS = {
  frx: "Philips FRx",
  hs1: "Philips HS1",
  zollPlus: "Zoll AED Plus",
  g5: "Zoll Powerheart G5",
  defibtech: "Defibtech Lifeline",
};

// The service allows a label photo ~35 s of model calls plus the second
// read; give it a little longer before giving up on it.
const TIMEOUT_MS = 45_000;

export function scanServiceHandles(itemId) {
  return Boolean(process.env.CV_SERVICE_URL && process.env.CV_SERVICE_TOKEN && ITEM_IDS[itemId]);
}

export class ScanServiceLimit extends Error {}

// media: [{ base64, mimeType }] — one photo. Returns the service's verdict
// (passed, confidence, notes, expiry_date, … plus meta), or throws.
export async function analyzeWithScanService(itemId, media, aedModel) {
  const base = process.env.CV_SERVICE_URL.replace(/\/$/, "");
  const form = new FormData();
  const { base64, mimeType } = media[0];
  form.append("file", new Blob([Buffer.from(base64, "base64")], { type: mimeType }), "photo");
  const profile = PROFILE_IDS[aedModel];
  if (profile) form.append("aedModel", profile);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/v1/checklist/${ITEM_IDS[itemId]}/analyze`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CV_SERVICE_TOKEN}` },
      body: form,
      signal: controller.signal,
    });
    if (res.status === 503) throw new ScanServiceLimit("AI service daily limit");
    if (!res.ok) throw new Error(`Scan service answered ${res.status}`);
    const result = await res.json();
    if (typeof result?.passed !== "boolean") throw new Error("Scan service sent an unexpected reply");
    return result;
  } finally {
    clearTimeout(timer);
  }
}
