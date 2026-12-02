// AED SmartX's own record of each customer organization — AEDs, pad and
// battery expiry, last inspection, plan and contacts — fetched from the
// SmartX server's key-protected campaign endpoint
// (GET /api/b2c/v1/campaign/hotel-fleet in smartxb2c-server).
//
// Optional: with SMARTX_API_URL / SMARTX_API_KEY unset the board simply
// works without SmartX data. Cached in memory for a few minutes so a team
// of callers refreshing the board doesn't hit SmartX on every load.
const CACHE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10_000;

let cache = null; // { at, value }
let inflight = null;

export function smartxConfigured() {
  return Boolean(process.env.SMARTX_API_URL && process.env.SMARTX_API_KEY);
}

async function fetchFleet() {
  const base = process.env.SMARTX_API_URL.replace(/\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/b2c/v1/campaign/hotel-fleet`, {
      headers: { "X-API-Key": process.env.SMARTX_API_KEY, Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`SmartX answered ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body?.organizations)) throw new Error("SmartX sent an unexpected reply");
    return { configured: true, ok: true, error: null, fetchedAt: new Date().toISOString(), orgs: body.organizations };
  } finally {
    clearTimeout(timer);
  }
}

export async function getSmartxFleet({ fresh = false } = {}) {
  if (!smartxConfigured()) return { configured: false, ok: false, error: null, fetchedAt: null, orgs: [] };
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  if (!inflight) {
    inflight = fetchFleet()
      .then((value) => {
        cache = { at: Date.now(), value };
        return value;
      })
      .catch((err) => {
        console.warn("SmartX fleet fetch failed:", err.message);
        // Keep showing the last good data rather than blanking the board.
        if (cache) return { ...cache.value, ok: false, error: `Showing data from ${cache.value.fetchedAt} — ${err.message}` };
        return { configured: true, ok: false, error: err.name === "AbortError" ? "SmartX took too long to answer" : err.message, fetchedAt: null, orgs: [] };
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
