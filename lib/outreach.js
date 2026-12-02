// The calling team's record of each hotel: who to speak to, what happened on
// the last call, when to try again, and whether the hotel opened or started
// its personal link. One document per hotel in `hotel_outreach`, keyed by
// hotelKey() — so it lines up with the ?h= link and survives renames in the
// form builder (a renamed option just gets a fresh record).
import connectDB from "./db";
import { HOTEL_KEY_PATTERN, hotelKey } from "./hotelMatch";
import { STATUS_BY_ID, NOTE_MAX, HISTORY_KEPT, istDate, addDays } from "./campaign";

const COLLECTION = "hotel_outreach";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const clip = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

let indexed = false;
async function col() {
  const d = await connectDB();
  const c = d.collection(COLLECTION);
  if (!indexed) {
    indexed = true;
    await c.createIndex({ next_follow_up: 1 }).catch(() => {});
  }
  return c;
}

export async function listOutreach() {
  const c = await col();
  const docs = await c.find({}).toArray();
  return new Map(docs.map((d) => [d._id, d]));
}

export async function getOutreach(key) {
  const c = await col();
  return c.findOne({ _id: key });
}

// One call outcome / edit from the board. `patch` fields are all optional:
//   status, note, nextFollowUp (YYYY-MM-DD or ""), assignee,
//   contactName, contactPhone, contactEmail, contactRole, smartxOrgId (or ""),
//   name, city (for hotels added by hand).
// `by` is the caller's name as typed on the board.
export async function updateOutreach(key, patch, by) {
  if (!HOTEL_KEY_PATTERN.test(key)) throw new Error("Bad hotel key");
  const now = new Date().toISOString();
  const today = istDate();
  const set = { updated_at: now };
  const entry = { at: now, by: clip(by, 60) || null };

  if (patch.status !== undefined) {
    const status = STATUS_BY_ID[patch.status];
    if (!status) throw new Error("Unknown status");
    set.status = status.id;
    entry.status = status.id;
    if (status.isCall) {
      set.last_called_at = now;
      entry.call = true;
    }
    if (status.id === "link_sent") set.link_sent_at = now;
    // Suggest the next try unless the caller picked a date themselves.
    if (patch.nextFollowUp === undefined) {
      set.next_follow_up = status.closes ? null : status.followUpDays ? addDays(today, status.followUpDays) : null;
    }
  }
  if (patch.nextFollowUp !== undefined) {
    if (patch.nextFollowUp && !DATE_RE.test(patch.nextFollowUp)) throw new Error("Bad follow-up date");
    set.next_follow_up = patch.nextFollowUp || null;
    entry.followUp = set.next_follow_up;
  }
  const note = clip(patch.note, NOTE_MAX);
  if (note) entry.note = note;

  for (const [field, column, max] of [
    ["assignee", "assignee", 60],
    ["contactName", "contact_name", 100],
    ["contactPhone", "contact_phone", 40],
    ["contactEmail", "contact_email", 120],
    ["contactRole", "contact_role", 60],
    ["city", "city", 60],
    // The hotel's display name, saved when the team sends a link for a
    // hotel that isn't in the form's own list (see lib/campaignLink.js).
    ["name", "name", 120],
  ]) {
    if (patch[field] !== undefined) set[column] = clip(patch[field], max) || null;
  }
  if (patch.contactEmail && set.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(set.contact_email)) {
    throw new Error("That email address doesn't look right");
  }
  if (patch.smartxOrgId !== undefined) {
    const id = clip(patch.smartxOrgId, 40);
    if (id && !/^[a-f0-9]{24}$|^none$/.test(id)) throw new Error("Bad SmartX organization id");
    set.smartx_org_id = id || null;
  }

  const update = {
    $set: set,
    $setOnInsert: { created_at: now },
  };
  if (entry.status || entry.note || entry.followUp !== undefined) {
    update.$push = { history: { $each: [entry], $slice: -HISTORY_KEPT } };
  }
  if (entry.call) update.$inc = { calls: 1 };
  const c = await col();
  await c.updateOne({ _id: key }, update, { upsert: true });
  return c.findOne({ _id: key });
}

// A hotel the team found that isn't in the form's hotel list.
export async function addManualHotel({ name, city }, by) {
  const clean = clip(name, 120);
  if (clean.length < 3) throw new Error("Enter the hotel's name");
  const key = hotelKey(clean);
  const c = await col();
  const now = new Date().toISOString();
  await c.updateOne(
    { _id: key },
    {
      $set: { name: clean, manual: true, city: clip(city, 60) || null, updated_at: now },
      $setOnInsert: { created_at: now, added_by: clip(by, 60) || null },
    },
    { upsert: true }
  );
  return key;
}

// Bulk contact import (pasted from a sheet). Only fills empty contact
// fields, so a number a caller already corrected is never overwritten.
export async function importContacts(rows, by) {
  const c = await col();
  const now = new Date().toISOString();
  let updated = 0;
  for (const r of rows) {
    const existing = (await c.findOne({ _id: r.key })) || {};
    const set = {};
    if (r.contactName && !existing.contact_name) set.contact_name = clip(r.contactName, 100);
    if (r.contactPhone && !existing.contact_phone) set.contact_phone = clip(r.contactPhone, 40);
    if (r.contactEmail && !existing.contact_email) set.contact_email = clip(r.contactEmail, 120);
    if (r.contactRole && !existing.contact_role) set.contact_role = clip(r.contactRole, 60);
    if (!Object.keys(set).length) continue;
    set.updated_at = now;
    await c.updateOne(
      { _id: r.key },
      {
        $set: set,
        $setOnInsert: { created_at: now },
        $push: { history: { $each: [{ at: now, by: clip(by, 60) || null, note: "Contact imported" }], $slice: -HISTORY_KEPT } },
      },
      { upsert: true }
    );
    updated++;
  }
  return updated;
}

// The hotel opened its personal link / moved past the first step. Counted,
// never trusted for completion — that only comes from a real submission.
export async function recordLinkEvent(key, event) {
  if (!HOTEL_KEY_PATTERN.test(key)) return;
  const now = new Date().toISOString();
  const c = await col();
  if (event === "open") {
    await c.updateOne(
      { _id: key },
      { $inc: { link_opens: 1 }, $set: { last_opened_at: now }, $min: { first_opened_at: now }, $setOnInsert: { created_at: now } },
      { upsert: true }
    );
  } else if (event === "start") {
    await c.updateOne(
      { _id: key },
      { $set: { last_started_at: now }, $min: { first_started_at: now }, $setOnInsert: { created_at: now } },
      { upsert: true }
    );
  }
}
