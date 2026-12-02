// One hotel shows up under several spellings: the campaign's own picker
// ("Courtyard Pune Hinjewadi"), what a responder typed under "Other", and the
// organization name on AED SmartX ("Courtyard by Marriott Pune Hinjewadi").
// Everything that joins those together goes through here, so the calling
// list, the completion count and the SmartX link all agree on which hotel is
// which.

// A stable, readable id for a hotel: used as the outreach record's key and
// as the ?h= value in each hotel's personal link.
export function hotelKey(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export const HOTEL_KEY_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/;

// Sub-brands first: "JW Marriott Pune" and "Pune Marriott" are different
// hotels, so each name gets the most specific brand it carries, and two
// names with different brands never match.
const BRANDS = [
  ["jw marriott", "jw"],
  ["ritz carlton", "ritz"],
  ["st regis", "stregis"],
  ["le meridien", "meridien"],
  ["four points", "fourpoints"],
  ["luxury collection", "luxury"],
  ["autograph collection", "autograph"],
  ["tribute portfolio", "tribute"],
  ["courtyard", "courtyard"],
  ["fairfield", "fairfield"],
  ["sheraton", "sheraton"],
  ["westin", "westin"],
  ["aloft", "aloft"],
  ["renaissance", "renaissance"],
  ["moxy", "moxy"],
  ["element", "element"],
  ["w hotel", "w"],
  ["marriott", "marriott"],
  ["hyatt", "hyatt"],
  ["taj", "taj"],
  ["vivanta", "vivanta"],
  ["oberoi", "oberoi"],
  ["trident", "trident"],
  ["itc", "itc"],
  ["radisson", "radisson"],
  ["novotel", "novotel"],
  ["ibis", "ibis"],
  ["hilton", "hilton"],
  ["lemon tree", "lemontree"],
  ["leela", "leela"],
];

const STOPWORDS = new Set([
  "the", "and", "by", "at", "of", "a", "an", "in",
  "hotel", "hotels", "resort", "resorts", "spa", "suites", "suite",
  "india", "pvt", "private", "ltd", "limited", "llp", "co", "company", "group",
]);

// Spelling variants that refer to the same place.
const ALIASES = {
  bangalore: "bengaluru",
  bombay: "mumbai",
  gurgaon: "gurugram",
  calcutta: "kolkata",
  madras: "chennai",
  trichy: "tiruchirappalli",
  baroda: "vadodara",
  cochin: "kochi",
  ncr: "delhi",
  newdelhi: "delhi",
};

function plain(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bnew delhi\b/g, "newdelhi")
    .trim();
}

export function brandOf(name) {
  const p = ` ${plain(name)} `;
  for (const [phrase, id] of BRANDS) {
    if (p.includes(` ${phrase} `)) return id;
  }
  return null;
}

export function nameTokens(name) {
  const p = plain(name)
    // "Courtyard by Marriott X" and "Courtyard X" are the same hotel: the
    // parent brand after "by" says nothing about which property it is.
    .replace(/\bby marriott\b/g, " ")
    .replace(/\bby sheraton\b/g, " ");
  const tokens = new Set();
  for (const raw of p.split(" ")) {
    if (!raw || STOPWORDS.has(raw)) continue;
    tokens.add(ALIASES[raw] || raw);
  }
  return tokens;
}

// 0..1 — Dice overlap of the significant words, zero when both names carry
// a brand and the brands differ.
export function matchScore(a, b) {
  const brandA = brandOf(a);
  const brandB = brandOf(b);
  if (brandA && brandB && brandA !== brandB) return 0;
  const A = nameTokens(a);
  const B = nameTokens(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const t of A) if (B.has(t)) shared++;
  if (shared === 0) return 0;
  // A lone shared word ("pune") is never enough on its own.
  if (shared === 1 && Math.min(A.size, B.size) > 1) return 0;
  return (2 * shared) / (A.size + B.size);
}

export const MATCH_THRESHOLD = 0.75;

// The candidate whose name best matches `name`, or null below the threshold.
export function bestMatch(name, candidates, nameOf = (c) => c.name, threshold = MATCH_THRESHOLD) {
  let best = null;
  let bestScore = 0;
  for (const c of candidates) {
    const s = matchScore(name, nameOf(c));
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  return bestScore >= threshold ? { item: best, score: bestScore } : null;
}

// Whether an AED SmartX organization looks like a hotel — used to bring
// SmartX hotel customers into the calling list next to the campaign's own
// hotel list.
const HOSPITALITY = /\b(hotel|hotels|resort|resorts|inn|suites|palace|retreat|marriott|courtyard|fairfield|sheraton|westin|aloft|renaissance|meridien|ritz|regis|moxy|hyatt|taj|vivanta|oberoi|trident|itc|radisson|novotel|ibis|hilton|lemon tree|leela|four points|jw)\b/i;

export function isHospitalityName(name) {
  return HOSPITALITY.test(plain(name));
}
