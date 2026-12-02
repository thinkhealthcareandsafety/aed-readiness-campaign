import { NextResponse } from "next/server";
import { isAdminAuthed } from "@/lib/adminAuth";
import { buildHotelBoard } from "@/lib/hotelBoard";
import { importContacts } from "@/lib/outreach";
import { bestMatch } from "@/lib/hotelMatch";

const MAX_ROWS = 1000;

// Splits one pasted line from Excel/Sheets (tabs) or a CSV (commas, with
// optional quotes).
function cells(line) {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim());
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"' && quoted) {
      cur += '"';
      i++;
    } else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const looksLikePhone = (v) => /^\+?[\d\s()-]{8,}$/.test(v);
const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// Pasted rows of: hotel, contact name, phone, email[, role] — in any order
// after the hotel name; phone and email are recognised by their shape.
// dryRun=1 shows what would match without saving.
export async function POST(request) {
  if (!(await isAdminAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text : "";
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, MAX_ROWS);
  if (!lines.length) return NextResponse.json({ error: "Paste at least one row" }, { status: 400 });

  const { rows } = await buildHotelBoard();
  const matched = [];
  const unmatched = [];
  for (const line of lines) {
    const [hotel, ...rest] = cells(line);
    if (!hotel || /^hotel( name)?$/i.test(hotel)) continue; // header row
    const m = bestMatch(hotel, rows, (r) => r.name, 0.7);
    if (!m) {
      unmatched.push(hotel);
      continue;
    }
    const entry = { key: m.item.key, hotel: m.item.name, given: hotel };
    for (const c of rest) {
      if (!c) continue;
      if (!entry.contactEmail && looksLikeEmail(c)) entry.contactEmail = c;
      else if (!entry.contactPhone && looksLikePhone(c)) entry.contactPhone = c;
      else if (!entry.contactName) entry.contactName = c;
      else if (!entry.contactRole) entry.contactRole = c;
    }
    matched.push(entry);
  }
  if (body?.dryRun) return NextResponse.json({ matched, unmatched });
  const updated = await importContacts(matched, body?.by);
  return NextResponse.json({ matched: matched.length, updated, unmatched });
}
