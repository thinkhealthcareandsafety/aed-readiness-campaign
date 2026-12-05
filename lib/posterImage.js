import fs from "fs";
import path from "path";
import sharp from "sharp";
import { parse as parseFont } from "opentype.js";
import { renderCertificate } from "@/lib/certificateImage";
import { pathData } from "@/lib/svgPath";

// Draws the LinkedIn campaign poster for one report (data from
// lib/campaignPoster.js). Laid out on a 1200×675 (16:9) grid and rendered at
// 2× for a sharp 2400×1350 PNG.
//
// Like the certificate, all text is turned into vector paths with opentype.js
// so the poster looks identical on the Linux server as it does locally.

const W = 1200;
const H = 675;
const SCALE = 2;

const C = {
  paper: "#f8f4eb",
  navy: "#0f2742",
  ink: "#16304d",
  soft: "#4d5b6c",
  mute: "#7a8594",
  line: "#ddd4c2",
  red: "#c8102e",
  lime: "#8cc63f",
  limeDeep: "#3f9d3a",
  gold: "#e3b54a",
  track: "#ebe4d5",
};

const FONT_DIR = path.join(process.cwd(), "public", "fonts");
const FONT_FILES = {
  serif: "Fraunces-600.woff",
  serifItalic: "Fraunces-500-italic.woff",
  sans: "Poppins-Regular.ttf",
  sansMedium: "Poppins-500.woff",
  sansSemi: "Poppins-600.woff",
  sansBold: "Poppins-700.woff",
};
let fonts = null;
function loadFonts() {
  if (fonts) return fonts;
  fonts = {};
  for (const [k, file] of Object.entries(FONT_FILES)) {
    const buf = fs.readFileSync(path.join(FONT_DIR, file));
    fonts[k] = parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return fonts;
}

const BRAND_DIR = path.join(process.cwd(), "public", "brand");
let logos = null;
// The supplied logo is a small raster with two artefacts that show on the
// poster: a near-invisible haze (alpha under ~10%) around the wordmark that
// reads as a grey box on cream, and dark specks inside the blue "health" tag.
// Both are cleaned here. The footer copy also turns the dark "think" and ™
// white for the navy band.
const isBlue = (r, b) => b > r + 50 && b > 140;
async function loadLogos() {
  if (logos) return logos;
  const { data, info } = await sharp(path.join(BRAND_DIR, "thinkhealth-logo.png")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => (y * info.width + x) * 4;
  const blueAt = (x, y) => x >= 0 && y >= 0 && x < info.width && y < info.height && data[at(x, y) + 3] > 200 && isBlue(data[at(x, y)], data[at(x, y) + 2]);
  // Inside the tag: blue within a few pixels on both sides, both ways. The
  // "k" of think touches the tag's corner but has open space on its left.
  const near = (x, y, dx, dy) => {
    for (let k = 1; k <= 14; k++) if (blueAt(x + dx * k, y + dy * k)) return true;
    return false;
  };
  const inTag = (x, y) => near(x, y, -1, 0) && near(x, y, 1, 0) && near(x, y, 0, -1) && near(x, y, 0, 1);
  let tag = [0, 0, 0], n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 250 && isBlue(data[i], data[i + 2])) {
      tag = [tag[0] + data[i], tag[1] + data[i + 1], tag[2] + data[i + 2]];
      n++;
    }
  }
  const tagRgb = tag.map((v) => Math.round(v / Math.max(n, 1)));
  const lumAt = (i) => 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
  const fix = [];
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = at(x, y);
      if (!data[i + 3] || isBlue(data[i], data[i + 2])) continue;
      if (lumAt(i) < 150 && inTag(x, y)) fix.push(i);
    }
  }
  for (const i of fix) [data[i], data[i + 1], data[i + 2], data[i + 3]] = [...tagRgb, 255];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 24) data[i + 3] = 0;
  const white = Buffer.from(data);
  for (let i = 0; i < white.length; i += 4) {
    if (white[i + 3] && !isBlue(white[i], white[i + 2]) && lumAt(i) < 150) white[i] = white[i + 1] = white[i + 2] = 255;
  }
  const png = async (buf) => `data:image/png;base64,${(await sharp(buf, { raw: info }).png().toBuffer()).toString("base64")}`;
  logos = { color: await png(data), white: await png(white) };
  return logos;
}
const LOGO_RATIO = 436 / 196;

// Drops characters the font can't draw (they'd render as empty boxes).
function drawable(font, text) {
  return [...String(text || "")].filter((ch) => /\s/.test(ch) || font.charToGlyphIndex(ch) > 0).join("").replace(/\s+/g, " ").trim();
}

// tracking is in poster pixels; opentype wants it as a fraction of the size.
const opts = (size, tracking) => ({ kerning: true, letterSpacing: tracking / size });

// Width of the ink run, without the spacing opentype adds after the last glyph.
function measure(font, text, size, tracking = 0) {
  if (!text) return 0;
  return font.getAdvanceWidth(text, size, opts(size, tracking)) - tracking;
}

// Path data for one line of text. anchor: start | middle | end.
function line(font, text, x, y, size, { tracking = 0, anchor = "start" } = {}) {
  if (!text) return "";
  const w = measure(font, text, size, tracking);
  const cx = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return pathData(font.getPath(text, cx, y, size, opts(size, tracking)));
}

// Largest size (down to min) at which the text fits; past that, an ellipsis.
function fit(font, text, maxW, size, min, tracking = 0) {
  let s = size;
  while (s > min && measure(font, text, s, tracking) > maxW) s -= 0.5;
  let t = text;
  if (measure(font, t, s, tracking) > maxW) {
    while (t.length > 1 && measure(font, `${t}…`, s, tracking) > maxW) t = t.slice(0, -1).trimEnd();
    t = `${t}…`;
  }
  return { text: t, size: s };
}

// Greedy word wrap; returns lines, or null if it needs more than maxLines.
function wrap(font, text, maxW, size, maxLines) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(font, next, size) <= maxW || !cur) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length <= maxLines && lines.every((l) => measure(font, l, size) <= maxW) ? lines : null;
}

const P = (d, fill, extra = "") => (d ? `<path d="${d}" fill="${fill}"${extra}/>` : "");

const fmtDate = (d) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });

// --- small marks -----------------------------------------------------------

const shield = (x, y, s, fill, inner) =>
  `<g transform="translate(${x} ${y}) scale(${s / 34})"><path d="M17 1 L32 7 V18 C32 27 25.5 33.5 17 37 C8.5 33.5 2 27 2 18 V7 Z" fill="${fill}"/>${inner}</g>`;
const shieldStar = (x, y, s, fill, star) =>
  shield(x, y, s, fill, `<path d="M17 9.5 L19.6 15 L25.5 15.6 L21 19.6 L22.3 25.4 L17 22.4 L11.7 25.4 L13 19.6 L8.5 15.6 L14.4 15 Z" fill="${star}"/>`);

// --- the poster ------------------------------------------------------------

export async function renderCampaignPoster(data) {
  const F = loadFonts();
  const logo = await loadLogos();
  const parts = [];
  const defs = [];

  // Background, glow behind the certificate, brand corner and footer band.
  defs.push(`
    <radialGradient id="glow" cx="900" cy="290" r="520" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="arc" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="${C.limeDeep}"/><stop offset="1" stop-color="${C.lime}"/>
    </linearGradient>
    <filter id="lift" x="-25%" y="-25%" width="150%" height="160%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="16"/><feOffset dy="20" result="b"/>
      <feFlood flood-color="${C.navy}" flood-opacity=".26"/><feComposite in2="b" operator="in" result="s1"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="2.5"/><feOffset dy="2" result="c"/>
      <feFlood flood-color="${C.navy}" flood-opacity=".14"/><feComposite in2="c" operator="in" result="s2"/>
      <feMerge><feMergeNode in="s1"/><feMergeNode in="s2"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="pillShadow" x="-20%" y="-50%" width="140%" height="220%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="7"/><feOffset dy="8" result="b"/>
      <feFlood flood-color="${C.navy}" flood-opacity=".35"/><feComposite in2="b" operator="in"/>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`);
  parts.push(`<rect width="${W}" height="${H}" fill="${C.paper}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>`);
  parts.push(`<path d="M0 0 H158 C100 16 40 52 0 104 Z" fill="${C.navy}"/><path d="M158 0 C100 16 40 52 0 104 V92 C38 46 94 12 140 0 Z" fill="${C.lime}"/>`);
  parts.push(`<path d="M0 ${H} V616 C320 622 760 610 ${W} 552 V${H} Z" fill="${C.navy}"/>`);
  parts.push(`<path d="M0 607 C320 613 760 600 ${W} 536 V552 C760 610 320 622 0 616 Z" fill="${C.lime}"/>`);

  // Campaign lockup: pure type. "AED READINESS" in red, "CAMPAIGN" in navy, year tag.
  const c1 = "AED READINESS ", c2 = "CAMPAIGN";
  parts.push(P(line(F.sansBold, c1, 76, 69, 16, { tracking: 2.4 }), C.red));
  const c1w = measure(F.sansBold, c1, 16, 2.4) + 2.4;
  parts.push(P(line(F.sansBold, c2, 76 + c1w, 69, 16, { tracking: 2.4 }), C.navy));
  const campEnd = 76 + c1w + measure(F.sansBold, c2, 16, 2.4);
  const year = String(data.year || 2026);
  const yw = measure(F.sansBold, year, 12, 1.2) + 20;
  parts.push(`<rect x="${campEnd + 12}" y="51" width="${yw}" height="24" rx="12" fill="${C.navy}"/>`);
  parts.push(P(line(F.sansBold, year, campEnd + 12 + yw / 2, 67.5, 12, { anchor: "middle", tracking: 1.2 }), C.lime));
  parts.push(`<line x1="${campEnd + yw + 28}" y1="63" x2="612" y2="63" stroke="${C.line}" stroke-width="1"/>`);

  // Headline.
  // Headline: a tight, heavy sans lead-in, then the promise itself set big in
  // red italic serif, "world" underlined with a hand-drawn lime stroke and the
  // full stop picked out in lime. Contrast of size and voice does the work.
  parts.push(P(line(F.sansBold, "I pledged for a", 74, 128, 42, { tracking: -1.6 }), C.navy));
  const hs = 88, hx = 70, hy = 210;
  const w1 = measure(F.serifItalic, "safer ", hs, -2) - 2;
  const w2 = measure(F.serifItalic, "world", hs, -2);
  parts.push(P(line(F.serifItalic, "safer world", hx, hy, hs, { tracking: -2 }), C.red));
  parts.push(P(line(F.serifItalic, ".", hx + w1 + w2 - 1, hy, hs), C.lime));
  const ux = hx + w1 + 6, uw = w2 - 4;
  parts.push(`<path d="M${ux} ${hy + 16} C${ux + uw * 0.3} ${hy + 9} ${ux + uw * 0.7} ${hy + 10} ${ux + uw} ${hy + 13}" fill="none" stroke="${C.lime}" stroke-width="6" stroke-linecap="round"/>`);

  // Who and where.
  const name = drawable(F.sansSemi, data.name) || "AED Readiness Champion";
  const nameFit = fit(F.sansSemi, name + (data.role ? `, ${data.role}` : ""), 520, 21, 15);
  parts.push(`<rect x="76" y="250" width="3" height="54" rx="1.5" fill="${C.red}"/>`);
  parts.push(P(line(F.sansSemi, nameFit.text, 94, 271, nameFit.size), C.navy));
  const place = drawable(F.sans, [data.hotel, data.city].filter(Boolean).join(", "));
  const placeFit = fit(F.sans, place, 480, 16.5, 12.5);
  parts.push(`<g transform="translate(94 282)"><path d="M6 0 C2.7 0 0 2.6 0 5.9 C0 10.3 6 16 6 16 C6 16 12 10.3 12 5.9 C12 2.6 9.3 0 6 0 Z" fill="${C.ink}"/><circle cx="6" cy="5.9" r="2.2" fill="${C.paper}"/></g>`);
  parts.push(P(line(F.sans, placeFit.text, 114, 296, placeFit.size), C.soft));

  // Score: the hero of the poster.
  const cx = 178, cy = 410, r = 84, sw = 11;
  const circ = 2 * Math.PI * r;
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${r + sw / 2 + 9}" fill="#ffffff" opacity=".7"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.track}" stroke-width="${sw}"/>`);
  if (data.score != null) {
    const v = Math.max(0, Math.min(100, data.score));
    if (v > 0) {
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#arc)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${((circ * Math.max(v, 2)) / 100).toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`
      );
    }
    const num = String(v);
    const ns = num.length > 2 ? 48 : 56;
    const numW = measure(F.serif, num, ns, -1);
    const denW = measure(F.sansSemi, "/100", 19);
    const x0 = cx - (numW + 3 + denW) / 2;
    parts.push(P(line(F.serif, num, x0, 420, ns, { tracking: -1 }), C.navy));
    parts.push(P(line(F.sansSemi, "/100", x0 + numW + 3, 420, 19), C.soft));
  } else {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#arc)" stroke-width="${sw}"/>`);
    parts.push(P(line(F.serif, "Audited", cx, 416, 38, { anchor: "middle", tracking: -0.6 }), C.navy));
  }
  parts.push(P(line(F.sansBold, "AED READINESS", cx, 446, 10.5, { anchor: "middle", tracking: 1.3 }), C.ink));
  parts.push(P(line(F.sansBold, data.score != null ? "SCORE" : "AUDIT DONE", cx, 460, 10.5, { anchor: "middle", tracking: 1.3 }), C.ink));

  // Assessed by Think Health.
  parts.push(`<line x1="300" y1="362" x2="300" y2="462" stroke="${C.line}" stroke-width="1"/>`);
  parts.push(P(line(F.sansMedium, "Assessed by", 330, 384, 17), C.soft));
  const lw = 196;
  parts.push(`<image x="322" y="392" width="${lw}" height="${(lw / LOGO_RATIO).toFixed(1)}" xlink:href="${logo.color}" href="${logo.color}"/>`);
  parts.push(P(line(F.sansMedium, fmtDate(data.assessedAt), 330, 500, 13), C.mute));

  // What they earned. Only things this report actually earned.
  const items = [];
  if (data.certificate) items.push({ icon: "star", a: "Good Samaritan", b: "Warrior certified" });
  if (data.smartx) items.push({ icon: "ecg", a: "1-year AEDSmartX", b: "unlocked" });
  if (items.length < 2) items.push({ icon: "check", a: "Verified AED", b: "readiness audit" });
  parts.push(`<line x1="76" y1="526" x2="612" y2="526" stroke="${C.line}" stroke-width="1"/>`);
  items.slice(0, 2).forEach((it, i) => {
    const x = i === 0 ? 80 : 350;
    if (i === 1) parts.push(`<line x1="322" y1="544" x2="322" y2="588" stroke="${C.line}" stroke-width="1"/>`);
    if (it.icon === "star") parts.push(shieldStar(x, 545, 32, C.navy, C.gold));
    else parts.push(`<circle cx="${x + 17}" cy="564" r="16" fill="${C.navy}"/><path d="M${x + 10} ${564.5} L${x + 15} ${569.5} L${x + 24.5} ${558}" fill="none" stroke="${C.lime}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
    parts.push(P(line(F.sansMedium, it.a, x + 48, 562, 15), C.navy));
    parts.push(P(line(F.sansMedium, it.b, x + 48, 581, 15), C.navy));
  });

  // Right: the real certificate, or a plain verified-property card when the
  // report hasn't earned one. Never a stand-in certificate.
  const bw = 470, bh = Math.round((bw * 1131) / 1600);
  const bx = 900 - bw / 2, by = 274 - bh / 2;
  if (data.certificate) {
    const certPng = await renderCertificate({ name: data.name, certificateNumber: data.certificate.number });
    const certJpg = await sharp(certPng).resize({ width: bw * SCALE + 80 }).jpeg({ quality: 90 }).toBuffer();
    const href = `data:image/jpeg;base64,${certJpg.toString("base64")}`;
    parts.push(`<g transform="rotate(3.2 900 274)">
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="#ffffff" filter="url(#lift)"/>
      <image x="${bx}" y="${by}" width="${bw}" height="${bh}" preserveAspectRatio="none" xlink:href="${href}" href="${href}"/>
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="none" stroke="${C.navy}" stroke-opacity=".08"/>
    </g>`);
  } else {
    // Sized to its content and centred where the certificate would sit.
    const hotel = drawable(F.serif, data.hotel) || "Hotel";
    let size = 36, lines = null;
    while (size >= 22 && !(lines = wrap(F.serif, hotel, bw - 84, size, 3))) size -= 1;
    if (!lines) {
      lines = [fit(F.serif, hotel, bw - 84, 22, 22).text];
      size = 22;
    }
    const lh = size * 1.14;
    const city = data.city ? drawable(F.sansMedium, data.city) : "";
    const ph = 58 + 14 + lines.length * lh + (city ? 28 : 0) + 26 + 96;
    const py = 274 - ph / 2;
    parts.push(`<rect x="${bx}" y="${py}" width="${bw}" height="${ph}" rx="8" fill="#ffffff" filter="url(#lift)"/>`);
    parts.push(`<path d="M${bx} ${py + 8} Q${bx} ${py} ${bx + 8} ${py} H${bx + bw - 8} Q${bx + bw} ${py} ${bx + bw} ${py + 8} V${py + 6} H${bx} Z" fill="${C.lime}"/>`);
    parts.push(P(line(F.sansBold, "VERIFIED PROPERTY", bx + 42, py + 58, 11, { tracking: 2.4 }), C.red));
    let y = py + 58 + 14 + size * 0.9;
    for (const l of lines) {
      parts.push(P(line(F.serif, l, bx + 42, y, size, { tracking: -0.4 }), C.navy));
      y += lh;
    }
    if (city) parts.push(P(line(F.sansMedium, city, bx + 42, y + 2, 15), C.soft));
    const ry = py + ph - 96;
    parts.push(`<line x1="${bx + 42}" y1="${ry}" x2="${bx + bw - 42}" y2="${ry}" stroke="${C.line}"/>`);
    parts.push(`<circle cx="${bx + 54}" cy="${ry + 40}" r="12" fill="${C.lime}"/><path d="M${bx + 48.5} ${ry + 40.5} L${bx + 52.5} ${ry + 44.5} L${bx + 59.5} ${ry + 35.5}" fill="none" stroke="${C.navy}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);
    parts.push(P(line(F.sansSemi, "AED readiness audit completed", bx + 78, ry + 37, 15), C.navy));
    parts.push(P(line(F.sans, `Assessed by Think Health · ${fmtDate(data.assessedAt)}`, bx + 78, ry + 58, 13), C.mute));
  }

  // Verified pill under the certificate.
  if (data.certificate) {
    // Full hotel name if it fits, else the part before the first comma
    // ("Mulberry Shades Bengaluru Nandi Hills"), else just the claim.
    const hotel = drawable(F.sansSemi, data.hotel);
    const tries = [hotel, hotel.split(",")[0].trim()].filter(Boolean).map((h) => `Verified AED audit · ${h}`);
    const label = tries.find((l) => measure(F.sansSemi, l, 13.5) <= 420) || "Verified AED audit";
    const t = fit(F.sansSemi, label, 420, 15, 13.5);
    const tw = measure(F.sansSemi, t.text, t.size);
    const pw = tw + 64, ph = 44, px = 900 - pw / 2, py = 474;
    parts.push(`<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="22" fill="${C.navy}" filter="url(#pillShadow)"/>`);
    parts.push(`<circle cx="${px + 25}" cy="${py + 22}" r="12" fill="${C.lime}"/><path d="M${px + 19.5} ${py + 22.5} L${px + 23.5} ${py + 26.5} L${px + 30.5} ${py + 17.5}" fill="none" stroke="${C.navy}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);
    parts.push(P(line(F.sansSemi, t.text, px + 46, py + 27.5, t.size), "#ffffff"));
  }

  // Footer: powered by Think Health, the campaign line, AEDSmartX.
  parts.push(P(line(F.sansSemi, "POWERED BY", 58, 650, 10, { tracking: 2.2 }), "#ffffff", ' fill-opacity=".7"'));
  const fx = 58 + measure(F.sansSemi, "POWERED BY", 10, 2.2) + 12;
  const fl = 116;
  parts.push(`<image x="${fx}" y="${(645 - fl / LOGO_RATIO / 2).toFixed(1)}" width="${fl}" height="${(fl / LOGO_RATIO).toFixed(1)}" xlink:href="${logo.white}" href="${logo.white}"/>`);
  const dx = fx + fl + 18;
  parts.push(`<line x1="${dx}" y1="634" x2="${dx}" y2="658" stroke="#ffffff" stroke-opacity=".3"/>`);
  parts.push(P(line(F.sansMedium, "TRAIN · PREPARE · SAVE LIVES", dx + 20, 651, 12.5, { tracking: 3.2 }), "#ffffff", ' fill-opacity=".88"'));
  parts.push(P(line(F.sansBold, "AEDSmartX", 1140, 652, 18, { anchor: "end" }), "#ffffff"));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
<defs>${defs.join("")}</defs>${parts.join("\n")}</svg>`;

  return sharp(Buffer.from(svg), { limitInputPixels: false }).png({ compressionLevel: 9 }).toBuffer();
}

export const POSTER_SIZE = { width: W * SCALE, height: H * SCALE };
