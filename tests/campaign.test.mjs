// Unit tests for the hotel calling list's joins and sales signals.
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

const lib = new URL("../lib/", import.meta.url).href;
const M = await import(lib + "hotelMatch.js");
const S = await import(lib + "salesSignals.js");
const C = await import(lib + "campaign.js");
const { HOTELS } = await import(lib + "hotels.js");

test("hotelKey is a stable, URL-safe id", () => {
  assert.equal(M.hotelKey("Aravali Marriott Resort & Spa, Delhi NCR"), "aravali-marriott-resort-and-spa-delhi-ncr");
  assert.equal(M.hotelKey("Le Méridien Jaipur"), "le-meridien-jaipur");
  for (const h of HOTELS) assert.match(M.hotelKey(h), M.HOTEL_KEY_PATTERN, h);
});

test("every listed hotel has a unique key", () => {
  const keys = HOTELS.filter((h) => h !== "Other").map(M.hotelKey);
  assert.equal(new Set(keys).size, keys.length);
});

test("SmartX and typed spellings match the listed hotel", () => {
  const yes = [
    ["Courtyard Pune Hinjewadi", "Courtyard by Marriott Pune Hinjewadi"],
    ["The Westin Pune Koregaon Park", "Westin Pune Koregaon Park"],
    ["Aloft Bengaluru Whitefield", "Aloft Bangalore Whitefield"],
    ["Courtyard Gurugram Downtown", "Courtyard by Marriott Gurgaon Downtown"],
  ];
  for (const [a, b] of yes) assert.ok(M.matchScore(a, b) >= M.MATCH_THRESHOLD, `${a} ~ ${b}: ${M.matchScore(a, b)}`);
});

test("different hotels in the same city never match", () => {
  const no = [
    ["JW Marriott Pune", "Pune Marriott Hotel"],
    ["Courtyard Pune Hinjewadi", "Fairfield by Marriott Pune Hinjewadi"],
    ["Courtyard Pune Chakan", "Courtyard Pune Hinjewadi"],
    ["Aloft Bengaluru Whitefield", "Fairfield by Marriott Bengaluru Whitefield"],
  ];
  for (const [a, b] of no) assert.ok(M.matchScore(a, b) < M.MATCH_THRESHOLD, `${a} vs ${b}: ${M.matchScore(a, b)}`);
});

test("bestMatch picks the right listed hotel, or none", () => {
  const rows = HOTELS.map((name) => ({ name }));
  assert.equal(M.bestMatch("Courtyard by Marriott Nashik", rows)?.item.name, "Courtyard Nashik");
  assert.equal(M.bestMatch("Random Guest House", rows), null);
});

test("hospitality filter keeps hotels, drops factories", () => {
  assert.ok(M.isHospitalityName("Hyatt Regency Pune"));
  assert.ok(M.isHospitalityName("Sunshine Resort Lonavala"));
  assert.ok(!M.isHospitalityName("Acme Factory Pvt Ltd"));
  assert.ok(!M.isHospitalityName("Hzkqkb LLC"));
});

test("expiry states use the IST day and a 90-day window", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  assert.equal(S.expiryState("2026-12-01", now), "expired");
  assert.equal(S.expiryState("2026-12-02", now), "due"); // last valid day is today
  assert.equal(S.expiryState("2027-03-02", now), "due"); // 90 days
  assert.equal(S.expiryState("2027-03-03", now), "ok");
  assert.equal(S.expiryState("2026-11", now), "expired"); // month-only: through 30 Nov
  assert.equal(S.expiryState("2026-12", now), "due");
  assert.equal(S.expiryState("", now), null);
  assert.equal(S.expiryState("garbage", now), null);
  // 20:00 UTC on 1 Dec is already 2 Dec in India.
  assert.equal(S.daysUntil("2026-12-02", new Date("2026-12-01T20:00:00Z")), 0);
});

test("needsOf counts expired and due pads/batteries", () => {
  const n = S.needsOf([
    { padsState: "expired", batteryState: "ok" },
    { padsState: "due", batteryState: "expired" },
    { padsState: null, batteryState: "due" },
  ]);
  assert.deepEqual(n, { padsExpired: 1, padsDue: 1, batteryExpired: 1, batteryDue: 1, total: 4 });
  assert.equal(S.needLabels(n)[0].tone, "bad");
});

test("phoneDigits makes a WhatsApp-ready number", () => {
  assert.equal(C.phoneDigits("98220 45173"), "919822045173");
  assert.equal(C.phoneDigits("+91 98220-45173"), "919822045173");
  assert.equal(C.phoneDigits("09822045173"), "919822045173");
  assert.equal(C.phoneDigits("+44 20 7946 0958"), "442079460958");
  assert.equal(C.phoneDigits("12345"), null);
  assert.equal(C.phoneDigits(""), null);
});

test("dates and messages", () => {
  assert.equal(C.istDate(new Date("2026-12-01T20:00:00Z")), "2026-12-02");
  assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(C.daysBetween("2026-12-02", "2026-12-12"), 10);
  const link = C.personalLink("https://x.example/", "courtyard-agra");
  assert.equal(link, "https://x.example/?h=courtyard-agra");
  const msg = C.inviteMessage({ hotel: "Courtyard Agra", contactName: "Rahul Sharma", caller: "Sagar", link });
  assert.match(msg, /^Hello Rahul, this is Sagar from Think Health\./);
  assert.ok(msg.includes(link));
});
