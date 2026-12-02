// The calling list: every hotel the campaign is chasing, joined with its
// audit (if submitted), its outreach record, and its AED SmartX account (if
// it is a SmartX customer). Built server-side on each load — a few hundred
// hotels, so plain in-memory joins are fine.
import { getFormSchema, listSubmissionsFull } from "./db";
import { listOutreach } from "./outreach";
import { getSmartxFleet } from "./smartx";
import { hotelKey, bestMatch, isHospitalityName } from "./hotelMatch";
import { HOTEL_CITY } from "./hotelCities";
import { fleetFromAnswers, expiryState, needsOf } from "./salesSignals";
import { DEFAULT_CAMPAIGN_END, istDate, daysBetween, addDays } from "./campaign";

const HISTORY_SENT = 30;
const TREND_DAYS = 14;

function hotelQuestion(schema) {
  for (const s of schema.sections) for (const q of s.questions) if (q.fieldRole === "hotel") return q;
  return null;
}

function pct(points, max) {
  return max > 0 ? Math.round((points / max) * 100) : 0;
}

function smartxSummary(org, matched, score) {
  const units = (org.units || []).map((u) => ({
    ...u,
    padsState: expiryState(u.padExpiry),
    batteryState: expiryState(u.batteryExpiry),
  }));
  const soonest = (field) =>
    units
      .map((u) => u[field])
      .filter(Boolean)
      .sort()[0] || null;
  return {
    id: org.id,
    name: org.name,
    city: org.city || null,
    phone: org.phone || null,
    email: org.email || null,
    contacts: org.contacts || [],
    aeds: org.aeds ?? units.length,
    sites: org.sites ?? null,
    inspections90: org.inspections90 ?? null,
    lastInspectionAt: org.lastInspectionAt || null,
    plan: org.plan || null,
    parent: org.parent || null,
    nextPadExpiry: soonest("padExpiry"),
    nextBatteryExpiry: soonest("batteryExpiry"),
    units: units.slice(0, 40),
    needs: needsOf(units),
    matched,
    score: score == null ? null : Math.round(score * 100) / 100,
  };
}

// Our own staff and demo sites: units parked there are not a customer's.
const OWN_SITE = /\b(think health|thcas)\b/i;

// A hotel group can hold every property's AEDs under one SmartX account
// (e.g. "Marriott Group of Hotels"), each unit tagged with its property as
// the site. Split such an account into one account per property so each
// AED shows on its own hotel's row. Near-duplicate site names ("Courtyard
// Agra" / "Courtyard by Marriott Agra") are merged and repeated serials
// counted once. Units left over (unnamed or our own demo sites) stay on the
// group account. Exported for checks.
export function splitGroupOrgs(orgs) {
  const out = [];
  for (const org of orgs) {
    const units = org.units || [];
    const sites = new Set(units.map((u) => (u.site || "").trim()).filter(Boolean));
    const hotelSites = [...sites].filter((s) => !OWN_SITE.test(s) && isHospitalityName(s));
    if (sites.size < 2 || hotelSites.length < 2) {
      out.push(org);
      continue;
    }
    const groups = [];
    const rest = [];
    for (const u of units) {
      const site = (u.site || "").trim();
      if (!site || !hotelSites.includes(site)) {
        if (!OWN_SITE.test(site)) rest.push(u);
        continue;
      }
      let g = groups.find((x) => hotelKey(x.name) === hotelKey(site)) || bestMatch(site, groups)?.item;
      if (!g) {
        g = { name: site, units: [], serials: new Set() };
        groups.push(g);
      }
      const serial = (u.serial || "").trim().toUpperCase();
      if (serial && g.serials.has(serial)) continue;
      if (serial) g.serials.add(serial);
      g.units.push(u);
    }
    for (const g of groups) {
      out.push({
        id: `${org.id}:${hotelKey(g.name)}`,
        name: g.name,
        city: null,
        phone: org.phone,
        email: org.email,
        contacts: org.contacts,
        aeds: g.units.length,
        sites: 1,
        plan: org.plan,
        parent: org.name,
        units: g.units,
      });
    }
    if (rest.length) out.push({ ...org, aeds: rest.length, units: rest, inspections90: null, lastInspectionAt: null });
  }
  return out;
}

function auditSummary(sub, schema) {
  const fleet = fleetFromAnswers(schema, sub.answers);
  return {
    id: sub.id,
    at: sub.created_at,
    name: `${sub.first_name || ""} ${sub.last_name || ""}`.trim() || null,
    phone: sub.phone || null,
    email: sub.email || null,
    hasAED: sub.has_aed === "yes",
    preparedPct: pct(sub.prepared_points, sub.prepared_max),
    totalPct: pct(sub.total_points, sub.total_max),
    aedCount: fleet.aedCount,
    units: fleet.units,
    needs: fleet.needs,
  };
}

export function outreachSummary(o) {
  if (!o) return { status: "not_contacted", history: [], calls: 0, linkOpens: 0 };
  return {
    status: o.status || "not_contacted",
    assignee: o.assignee || null,
    contactName: o.contact_name || null,
    contactPhone: o.contact_phone || null,
    contactEmail: o.contact_email || null,
    contactRole: o.contact_role || null,
    nextFollowUp: o.next_follow_up || null,
    lastCalledAt: o.last_called_at || null,
    calls: o.calls || 0,
    linkSentAt: o.link_sent_at || null,
    linkOpens: o.link_opens || 0,
    firstOpenedAt: o.first_opened_at || null,
    lastOpenedAt: o.last_opened_at || null,
    startedAt: o.first_started_at || null,
    smartxOrgId: o.smartx_org_id || null,
    history: (o.history || []).slice(-HISTORY_SENT).reverse(),
    updatedAt: o.updated_at || null,
  };
}

function bestContact(row) {
  const o = row.outreach;
  if (o.contactPhone || o.contactEmail) {
    return { name: o.contactName, phone: o.contactPhone, email: o.contactEmail, role: o.contactRole, source: "Saved by team" };
  }
  if (row.audit && (row.audit.phone || row.audit.email)) {
    return { name: row.audit.name, phone: row.audit.phone, email: row.audit.email, role: "Filled the audit", source: "From the audit" };
  }
  const sx = row.smartx;
  if (sx) {
    const c = sx.contacts.find((x) => x.phone) || sx.contacts.find((x) => x.email);
    if (c) return { name: c.name, phone: c.phone, email: c.email, role: c.role, source: "AED SmartX" };
    if (sx.phone || sx.email) return { name: null, phone: sx.phone, email: sx.email, role: null, source: "AED SmartX" };
  }
  return null;
}

function stageOf(row) {
  if (row.audit) return "completed";
  if (row.outreach.startedAt) return "started";
  if (row.outreach.firstOpenedAt) return "opened";
  if (row.outreach.status !== "not_contacted") return "contacted";
  return "not_contacted";
}

export async function buildHotelBoard({ freshSmartx = false } = {}) {
  const [schema, submissions, outreach, smartx] = await Promise.all([
    getFormSchema(),
    listSubmissionsFull(),
    listOutreach(),
    getSmartxFleet({ fresh: freshSmartx }),
  ]);
  const today = istDate();

  // 1. The hotels: the form's own list, then any the team added by hand.
  const rows = [];
  const byKey = new Map();
  const addRow = (name, city, source) => {
    const key = hotelKey(name);
    if (!key || byKey.has(key)) return byKey.get(key);
    const row = { key, name, city: city || null, source };
    rows.push(row);
    byKey.set(key, row);
    return row;
  };
  const hq = hotelQuestion(schema);
  for (const o of hq?.options || []) {
    if (o.value === "Other" || o.allowFreeText) continue;
    addRow(o.label, HOTEL_CITY[o.label] || HOTEL_CITY[o.value], "campaign");
  }
  for (const o of outreach.values()) {
    if (o.manual && o.name) addRow(o.name, o.city, "manual");
  }

  // 2. AED SmartX organizations: matched to a listed hotel by name (or the
  // team's manual link), and hotel-like customers not on the list join it.
  const orgs = splitGroupOrgs(smartx.orgs || []);
  const orgById = new Map(orgs.map((o) => [String(o.id), o]));
  // A manual link made to a whole group account before the split still works.
  for (const o of smartx.orgs || []) if (!orgById.has(String(o.id))) orgById.set(String(o.id), o);
  const claimedOrgs = new Set();
  for (const row of rows) {
    const manual = outreach.get(row.key)?.smartx_org_id;
    if (manual === "none") continue;
    if (manual && orgById.has(manual)) {
      row.smartx = smartxSummary(orgById.get(manual), "manual", null);
      claimedOrgs.add(manual);
      continue;
    }
    const m = bestMatch(row.name, orgs);
    if (m) {
      row.smartx = smartxSummary(m.item, "auto", m.score);
      claimedOrgs.add(String(m.item.id));
    }
  }
  for (const org of orgs) {
    if (claimedOrgs.has(String(org.id)) || !isHospitalityName(org.name)) continue;
    const row = addRow(org.name, org.city, "smartx");
    if (row && !row.smartx) row.smartx = smartxSummary(org, "auto", 1);
  }

  // 3. Audits: by the personal link they came from, else by hotel name.
  // An audit for a hotel nobody listed still counts — it gets its own row.
  const auditsByKey = new Map();
  for (const sub of submissions) {
    let key = sub.campaign_ref && byKey.has(sub.campaign_ref) ? sub.campaign_ref : null;
    if (!key && sub.hotel) {
      const exact = hotelKey(sub.hotel);
      if (byKey.has(exact)) key = exact;
      else {
        const m = bestMatch(sub.hotel, rows);
        key = m ? m.item.key : addRow(sub.hotel, null, "form")?.key;
      }
    }
    if (!key) continue;
    const list = auditsByKey.get(key) || [];
    list.push(sub);
    auditsByKey.set(key, list);
  }

  // 4. Outreach + derived fields.
  for (const row of rows) {
    const subs = auditsByKey.get(row.key) || [];
    row.auditCount = subs.length;
    row.audit = subs.length ? auditSummary(subs[0], schema) : null; // newest first
    row.outreach = outreachSummary(outreach.get(row.key));
    if (!row.city && outreach.get(row.key)?.city) row.city = outreach.get(row.key).city;
    row.contact = bestContact(row);
    row.stage = stageOf(row);
    row.needs = row.audit?.hasAED ? row.audit.needs : row.smartx?.needs || null;
    row.due =
      row.stage !== "completed" &&
      row.outreach.status !== "not_interested" &&
      !!row.outreach.nextFollowUp &&
      row.outreach.nextFollowUp <= today;
  }

  return { rows, kpis: kpisOf(rows, today), smartx: { configured: smartx.configured, ok: smartx.ok, error: smartx.error, fetchedAt: smartx.fetchedAt, orgCount: orgs.length, orgs: orgs.map((o) => ({ id: String(o.id), name: o.name, city: o.city || null, parent: o.parent || null })) }, today };
}

function kpisOf(rows, today) {
  const end = process.env.CAMPAIGN_END_DATE && /^\d{4}-\d{2}-\d{2}$/.test(process.env.CAMPAIGN_END_DATE) ? process.env.CAMPAIGN_END_DATE : DEFAULT_CAMPAIGN_END;
  const count = (fn) => rows.reduce((n, r) => n + (fn(r) ? 1 : 0), 0);
  const total = rows.length;
  const completed = count((r) => r.stage === "completed");
  const daysLeft = Math.max(0, daysBetween(today, end) + 1); // including today
  const remaining = total - completed;

  let callsToday = 0;
  const completionsByDay = new Map();
  for (const r of rows) {
    for (const h of r.outreach.history) if (h.call && istDate(new Date(h.at)) === today) callsToday++;
    if (r.audit) {
      const day = istDate(new Date(r.audit.at));
      completionsByDay.set(day, (completionsByDay.get(day) || 0) + 1);
    }
  }
  const trend = [];
  for (let i = TREND_DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    trend.push({ day, count: completionsByDay.get(day) || 0 });
  }

  return {
    total,
    completed,
    completedPct: total ? Math.round((completed / total) * 100) : 0,
    completedToday: completionsByDay.get(today) || 0,
    started: count((r) => r.stage === "started"),
    opened: count((r) => r.stage === "opened"),
    contacted: count((r) => r.stage === "contacted"),
    notContacted: count((r) => r.stage === "not_contacted"),
    due: count((r) => r.due),
    noPhone: count((r) => r.stage !== "completed" && !r.contact?.phone),
    callsToday,
    salesLeads: count((r) => (r.needs?.total || 0) > 0),
    onSmartx: count((r) => !!r.smartx),
    endDate: end,
    daysLeft,
    perDayNeeded: daysLeft > 0 ? Math.ceil(remaining / daysLeft) : remaining,
    trend,
  };
}
