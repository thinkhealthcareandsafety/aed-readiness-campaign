"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  OUTREACH_STATUSES,
  STATUS_BY_ID,
  istDate,
  addDays,
  phoneDigits,
  personalLink,
  inviteMessage,
  reminderMessage,
} from "@/lib/campaign";
import { needLabels } from "@/lib/salesSignals";
import { stateOf } from "@/lib/cityState";
import { chainOf } from "@/lib/hotels";

// The campaign's calling list. One screen for the whole team: who to call
// next, one tap to call or WhatsApp the hotel its personal link, and a
// two-tap way to log what happened. Works on a phone first — most calls are
// made from one.

const CALLER_KEY = "aed-caller-name";

const STAGES = {
  completed: { label: "Form completed", tone: "good" },
  started: { label: "Started form", tone: "info" },
  opened: { label: "Opened link", tone: "info" },
  contacted: { label: "Contacted", tone: "muted" },
  not_contacted: { label: "Not contacted", tone: "muted" },
};

const NO_ANSWER = new Set(["call_not_picked", "busy_call_back", "wrong_number"]);

// Hotels already on AED SmartX and hotels marked "Not interested" each live
// in their own tab only, so they never clutter the calling tabs or "All".
const parked = (r) => !!r.smartx || r.outreach.status === "not_interested";
const FILTERS = [
  { id: "next", label: "Call next", test: (r) => !parked(r) && r.stage !== "completed" },
  { id: "due", label: "Follow-up due", test: (r) => !parked(r) && r.due },
  { id: "not_contacted", label: "Not contacted", test: (r) => !parked(r) && r.stage === "not_contacted" },
  { id: "no_answer", label: "No answer", test: (r) => !parked(r) && r.stage !== "completed" && NO_ANSWER.has(r.outreach.status) },
  {
    id: "warm",
    label: "Opened, not finished",
    test: (r) => !parked(r) && (r.stage === "opened" || r.stage === "started" || (r.stage !== "completed" && ["promised", "interested"].includes(r.outreach.status))),
  },
  { id: "completed", label: "Completed", test: (r) => r.stage === "completed" },
  { id: "leads", label: "Sales leads", test: (r) => !parked(r) && (r.needs?.total || 0) > 0 },
  { id: "all", label: "All", test: (r) => !parked(r) },
  { id: "not_interested", label: "Not interested", test: (r) => !r.smartx && r.outreach.status === "not_interested" },
  { id: "smartx", label: "On AED SmartX", test: (r) => !!r.smartx },
];

const PRIMARY_TABS = ["next", "due", "leads", "completed", "all", "not_interested", "smartx"];

const PRIORITY = { due: 0, warm: 1, not_contacted: 2, other: 3, completed: 4 };
function priorityOf(r) {
  if (r.stage === "completed") return PRIORITY.completed;
  if (r.due) return PRIORITY.due;
  if (r.stage === "opened" || r.stage === "started") return PRIORITY.warm;
  if (r.stage === "not_contacted") return PRIORITY.not_contacted;
  return PRIORITY.other;
}

const fmtDate = (iso) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
const fmtFull = (iso) =>
  iso ? new Date(iso.length <= 10 ? `${iso.length === 7 ? `${iso}-01` : iso}T00:00:00` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

function followUpText(date, today) {
  if (!date) return null;
  if (date < today) return { text: `Follow-up overdue · ${fmtDate(date)}`, tone: "bad" };
  if (date === today) return { text: "Follow-up today", tone: "warn" };
  if (date === addDays(today, 1)) return { text: "Follow-up tomorrow", tone: "muted" };
  return { text: `Follow-up ${fmtDate(date)}`, tone: "muted" };
}

function expiryTone(state) {
  return state === "expired" ? "bad" : state === "due" ? "warn" : state === "ok" ? "good" : "muted";
}

export default function HotelsBoard({ baseUrl }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState(null);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [group, setGroup] = useState("");
  const [city, setCity] = useState("");
  const [assignee, setAssignee] = useState("");
  const [sort, setSort] = useState("priority");
  const [openKey, setOpenKey] = useState(null);
  const [editContact, setEditContact] = useState(false);
  const [caller, setCallerState] = useState("");
  const [toast, setToast] = useState(null);
  const [panel, setPanel] = useState(null); // "import" | "add"

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of a browser-only value after mount
      setCallerState(localStorage.getItem(CALLER_KEY) || "");
    } catch {
      // no storage: caller name just isn't remembered
    }
  }, []);
  const setCaller = (name) => {
    setCallerState(name);
    try {
      localStorage.setItem(CALLER_KEY, name);
    } catch {
      // ignore
    }
  };

  const load = useCallback(async ({ fresh = false } = {}) => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/admin/hotels${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(`Couldn't load the list (${res.status})`);
      setData(await res.json());
      setLoadError(null);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load();
    // Other callers are working the same list: pick up their changes.
    const t = setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const counts = useMemo(() => {
    const inGroup = group ? rows.filter((r) => chainOf(r.name) === group) : rows;
    return Object.fromEntries(FILTERS.map((f) => [f.id, inGroup.filter(f.test).length]));
  }, [rows, group]);
  const today = data?.today || istDate();

  const activeFilter = filter || "next";
  const [showFilters, setShowFilters] = useState(false);
  const [menu, setMenu] = useState(false);
  const extraFilters = (group ? 1 : 0) + (state ? 1 : 0) + (city ? 1 : 0) + (assignee ? 1 : 0) + (sort !== "priority" ? 1 : 0) + (PRIMARY_TABS.includes(activeFilter) ? 0 : 1);
  const states = useMemo(() => [...new Set(rows.map((r) => stateOf(r.city)))].sort((a, b) => (a === "Other") - (b === "Other") || a.localeCompare(b)), [rows]);
  const cities = useMemo(() => [...new Set(rows.filter((r) => !state || stateOf(r.city) === state).map((r) => r.city).filter(Boolean))].sort(), [rows, state]);
  const assignees = useMemo(() => [...new Set(rows.map((r) => r.outreach.assignee).filter(Boolean))].sort(), [rows]);

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.id === activeFilter) || FILTERS[0];
    const q = query.trim().toLowerCase();
    const qd = q.replace(/\D/g, "").replace(/^(91|0)(?=\d{10})/, "");
    // Typing in search looks through every hotel, whatever tab is open, so
    // a hotel in SmartX, Completed or Not interested is never "missing".
    let list = rows.filter(
      (r) =>
        (q ? true : f.test(r)) &&
        (!group || chainOf(r.name) === group) &&
        (!state || stateOf(r.city) === state) &&
        (!city || r.city === city) &&
        (!assignee || (assignee === "__none" ? !r.outreach.assignee : r.outreach.assignee === assignee)) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          (r.city || "").toLowerCase().includes(q) ||
          stateOf(r.city).toLowerCase().includes(q) ||
          (r.contact?.name || "").toLowerCase().includes(q) ||
          (r.contact?.role || "").toLowerCase().includes(q) ||
          (r.contact?.email || "").toLowerCase().includes(q) ||
          (qd.length >= 3 && (r.contact?.phone || "").replace(/\D/g, "").includes(qd)))
    );
    const byName = (a, b) => a.name.localeCompare(b.name);
    if (sort === "name") list = [...list].sort(byName);
    else if (sort === "city") list = [...list].sort((a, b) => (a.city || "~").localeCompare(b.city || "~") || byName(a, b));
    else if (sort === "updated") list = [...list].sort((a, b) => (b.outreach.updatedAt || "").localeCompare(a.outreach.updatedAt || ""));
    else
      list = [...list].sort(
        (a, b) =>
          priorityOf(a) - priorityOf(b) ||
          (a.contact?.phone ? 0 : 1) - (b.contact?.phone ? 0 : 1) ||
          (a.outreach.nextFollowUp || "9999").localeCompare(b.outreach.nextFollowUp || "9999") ||
          (b.needs?.total || 0) - (a.needs?.total || 0) ||
          byName(a, b)
      );
    return list;
  }, [rows, activeFilter, query, group, state, city, assignee, sort]);

  const openRow = rows.find((r) => r.key === openKey) || null;

  // Saves one change for one hotel, shows it at once, then re-syncs.
  async function save(row, patch, message) {
    const res = await fetch(`/api/admin/hotels/${encodeURIComponent(row.key)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...patch, by: caller || null }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Couldn't save");
    setData((d) => d && { ...d, rows: d.rows.map((r) => (r.key === row.key ? { ...r, outreach: body.outreach } : r)) });
    if (message) setToast(message);
    load();
    return body.outreach;
  }

  function linkFor(row) {
    return personalLink(baseUrl, row.key);
  }

  // The name goes along for hotels outside the form's own list, so their
  // personal link can greet them (see lib/campaignLink.js).
  const nameFor = (row) => (row.source === "campaign" ? {} : { name: row.name });

  async function sendWhatsApp(row, kind) {
    const link = linkFor(row);
    const text =
      kind === "reminder"
        ? reminderMessage({ hotel: row.name, contactName: row.contact?.name, link })
        : inviteMessage({ hotel: row.name, contactName: row.contact?.name, caller, link });
    const digits = phoneDigits(row.contact?.phone);
    window.open(`https://wa.me/${digits || ""}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    if (row.stage !== "completed") {
      await save(
        row,
        { status: "link_sent", note: kind === "reminder" ? "Reminder sent on WhatsApp" : "Invite sent on WhatsApp", ...nameFor(row) },
        "Logged: link sent on WhatsApp"
      ).catch((e) => setToast(e.message));
    }
  }

  async function copyLink(row) {
    const link = linkFor(row);
    try {
      await navigator.clipboard.writeText(link);
      setToast("Link copied");
    } catch {
      window.prompt("Copy this link", link);
    }
    if (row.source !== "campaign") save(row, nameFor(row)).catch(() => {});
  }

  function emailHref(row) {
    const link = linkFor(row);
    const subject = `Free AED Readiness Check for ${row.name}`;
    return `mailto:${row.contact?.email || ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      inviteMessage({ hotel: row.name, contactName: row.contact?.name, caller, link })
    )}`;
  }

  if (!data) {
    return (
      <div className="hb-page">
        <BoardHeader caller={caller} setCaller={setCaller} />
        {loadError ? (
          <div className="hb-alert bad">
            {loadError} <button className="hb-link-btn" onClick={() => load()}>Try again</button>
          </div>
        ) : (
          <div className="hb-skeleton" aria-busy="true">
            <div />
            <div />
            <div />
          </div>
        )}
      </div>
    );
  }

  const k = data.kpis;

  return (
    <div className="hb-page">
      <BoardHeader caller={caller} setCaller={setCaller} />

      <section className="ceo-summary" aria-label="Campaign progress">
        <div className="ceo-goal">
          <p className="ceo-goal-line">
            <strong className="tabular">{k.completed}</strong> of <span className="tabular">{k.total}</span> hotels done
          </p>
          <div className="ceo-bar" role="progressbar" aria-valuenow={k.completedPct} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${Math.max(k.completedPct, k.completed ? 2 : 0)}%` }} />
          </div>
          <p className="ceo-goal-sub">
            {k.daysLeft > 0 ? (
              <>
                {k.daysLeft} day{k.daysLeft === 1 ? "" : "s"} left · need {k.perDayNeeded}/day
              </>
            ) : (
              <>Campaign ended {fmtDate(k.endDate)}</>
            )}{" "}
            · {k.callsToday} call{k.callsToday === 1 ? "" : "s"} today
          </p>
        </div>
        <div className="ceo-quick">
          <button className={`ceo-q tone-warn${activeFilter === "due" ? " is-on" : ""}`} onClick={() => setFilter("due")}>
            <b className="tabular">{counts.due}</b>
            <span>Follow-ups due</span>
          </button>
          <button className={`ceo-q tone-good${activeFilter === "leads" ? " is-on" : ""}`} onClick={() => setFilter("leads")}>
            <b className="tabular">{counts.leads}</b>
            <span>Sales leads</span>
          </button>
          <button className={`ceo-q tone-info${activeFilter === "warm" ? " is-on" : ""}`} onClick={() => setFilter("warm")}>
            <b className="tabular">{counts.warm}</b>
            <span>Opened link, not finished</span>
          </button>
        </div>
      </section>

      {data.smartx.configured && !data.smartx.ok && (
        <div className="hb-alert warn">
          AED SmartX data unavailable: {data.smartx.error || "unknown error"}.{" "}
          <button className="hb-link-btn" onClick={() => load({ fresh: true })}>Retry</button>
        </div>
      )}

      <div className="ceo-tabs" role="tablist" aria-label="Which hotels">
        {[...PRIMARY_TABS, ...(PRIMARY_TABS.includes(activeFilter) ? [] : [activeFilter])].map((id) => FILTERS.find((x) => x.id === id)).map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={activeFilter === f.id}
            className={`ceo-tab${activeFilter === f.id ? " is-active" : ""}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
            <span className="tabular">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      <div className="ceo-toolbar">
        <label className="ceo-search">
          <SearchIcon />
          <input type="search" placeholder="Search hotel, person or phone" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search" />
        </label>
        <button className={`ceo-tool${showFilters || extraFilters ? " is-on" : ""}`} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          Filters{extraFilters ? <span className="ceo-badge">{extraFilters}</span> : null}
        </button>
        <div className="ceo-menu-wrap">
          <button className="ceo-tool" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="More actions">
            •••
          </button>
          {menu && (
            <div className="ceo-menu" role="menu" onClick={() => setMenu(false)}>
              <button role="menuitem" onClick={() => setPanel("add")}>+ Add hotel</button>
              <button role="menuitem" onClick={() => setPanel("import")}>Import contacts</button>
              {/* A file download, not a page: a plain navigation, not <Link>. */}
              <button role="menuitem" onClick={() => (window.location.href = "/api/admin/hotels/export")}>Export to Excel</button>
              <button role="menuitem" onClick={() => load({ fresh: true })} disabled={refreshing}>{refreshing ? "Refreshing…" : "Refresh now"}</button>
            </div>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="ceo-filters">
          <div className="ceo-filter-chips">
            {FILTERS.filter((f) => !PRIMARY_TABS.includes(f.id)).map((f) => (
              <button key={f.id} className={`ceo-chip${activeFilter === f.id ? " is-on" : ""}`} onClick={() => setFilter(activeFilter === f.id ? "next" : f.id)}>
                {f.label} <span className="tabular">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <div className="ceo-filter-selects">
            <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Hotel group">
              <option value="">All hotel groups</option>
              <option value="marriott">Marriott</option>
              <option value="oberoi">Oberoi &amp; Trident</option>
            </select>
            <select value={state} onChange={(e) => (setState(e.target.value), setCity(""))} aria-label="State">
              <option value="">All states</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assigned to">
              <option value="">Anyone</option>
              <option value="__none">Unassigned</option>
              {assignees.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="priority">Who to call first</option>
              <option value="name">Name A–Z</option>
              <option value="city">City</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>
          {extraFilters > 0 && (
            <button className="hb-link-btn" onClick={() => (setGroup(""), setState(""), setCity(""), setAssignee(""), setSort("priority"), setFilter("next"))}>
              Clear filters
            </button>
          )}
          <details className="ceo-details">
            <summary>Campaign details</summary>
            <div className="hb-tiles">
              <Tile label="Completed today" value={k.completedToday} />
              <Tile label="Calls today" value={k.callsToday} />
              <Tile label="Not contacted" value={k.notContacted} onClick={() => setFilter("not_contacted")} />
              <Tile label="Opened, not finished" value={k.opened + k.started} onClick={() => setFilter("warm")} />
            </div>
            <Sparkline trend={k.trend} />
            <Funnel k={k} />
          </details>
        </div>
      )}

      <p className="hb-count">
        {visible.length} hotel{visible.length === 1 ? "" : "s"}
        {query.trim() ? " found across all hotels" : sort === "priority" && activeFilter === "next" && visible.length > 0 ? " · best to call first at the top" : ""}
        {visible.length === 0 && (query.trim() ? " — check the spelling or number." : " — nothing here. Try “All”.")}
      </p>

      <ul className="hb-list">
        {visible.map((r) => (
          <HotelCard
            key={r.key}
            row={r}
            today={today}
            onOpen={() => (setEditContact(false), setOpenKey(r.key))}
            onCall={() => (setEditContact(false), setOpenKey(r.key))}
            onEditContact={() => (setEditContact(true), setOpenKey(r.key))}
            onWhatsApp={() => sendWhatsApp(r, r.outreach.status === "not_contacted" ? "invite" : "reminder")}
          />
        ))}
      </ul>

      {openRow && (
        <HotelSheet
          row={openRow}
          focusContact={editContact}
          today={today}
          caller={caller}
          smartxOrgs={data.smartx.orgs}
          assignees={assignees}
          link={linkFor(openRow)}
          emailHref={emailHref(openRow)}
          onClose={() => setOpenKey(null)}
          onSave={(patch, msg) => save(openRow, { ...patch, ...(patch.status ? nameFor(openRow) : {}) }, msg)}
          onWhatsApp={(kind) => sendWhatsApp(openRow, kind)}
          onCopy={() => copyLink(openRow)}
        />
      )}

      {panel === "import" && <ImportPanel caller={caller} onClose={() => setPanel(null)} onDone={(m) => (setPanel(null), setToast(m), load())} />}
      {panel === "add" && <AddHotelPanel caller={caller} onClose={() => setPanel(null)} onDone={(m) => (setPanel(null), setToast(m), load())} />}

      {toast && (
        <div className="hb-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function BoardHeader({ caller, setCaller }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  return (
    <header className="hb-header">
      <div className="hb-header-left">
        <Link href="/admin" className="hb-back" aria-label="Back to dashboard">
          ←
        </Link>
        <div>
          <h1>Hotel calling list</h1>
          <p>AED Readiness Campaign</p>
        </div>
      </div>
      {editing || !caller ? (
        <form
          className="hb-caller-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) {
              setCaller(draft.trim());
              setEditing(false);
            }
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Your name (for call log)"
            aria-label="Your name"
            maxLength={60}
          />
          <button className="btn btn-primary hb-sm" type="submit">
            Save
          </button>
        </form>
      ) : (
        <button
          className="hb-caller"
          onClick={() => {
            setDraft(caller);
            setEditing(true);
          }}
          title="Change your name"
        >
          <span className="hb-avatar">{caller.slice(0, 1).toUpperCase()}</span>
          {caller}
        </button>
      )}
    </header>
  );
}

function Tile({ label, value, sub, tone, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`hb-tile${tone ? ` tone-${tone}` : ""}${onClick ? " is-button" : ""}`} onClick={onClick}>
      <span className="hb-tile-value tabular">{value}</span>
      <span className="hb-tile-label">{label}</span>
      {sub && <span className="hb-tile-sub">{sub}</span>}
    </Tag>
  );
}

function Sparkline({ trend }) {
  if (!trend?.length) return null;
  const max = Math.max(1, ...trend.map((t) => t.count));
  return (
    <div className="hb-spark" aria-label="Audits completed per day, last 14 days">
      {trend.map((t) => (
        <div key={t.day} className="hb-spark-col" title={`${fmtDate(t.day)}: ${t.count}`}>
          <div className="hb-spark-bar" style={{ height: `${(t.count / max) * 100}%` }} />
        </div>
      ))}
      <span className="hb-spark-label">Audits per day · last 14 days</span>
    </div>
  );
}

function Funnel({ k }) {
  const steps = [
    { label: "Not contacted", n: k.notContacted },
    { label: "Contacted", n: k.contacted },
    { label: "Opened link", n: k.opened },
    { label: "Started form", n: k.started },
    { label: "Completed", n: k.completed },
  ];
  return (
    <div className="hb-funnel" aria-label="Where every hotel is">
      {steps.map((s) => (
        <div key={s.label} className="hb-funnel-step" style={{ flexGrow: Math.max(s.n, k.total * 0.06) }}>
          <span className="tabular">{s.n}</span>
          <small>{s.label}</small>
        </div>
      ))}
    </div>
  );
}

function Pill({ tone = "muted", children }) {
  return <span className={`hb-pill tone-${tone}`}>{children}</span>;
}

function HotelCard({ row, today, onOpen, onCall, onWhatsApp, onEditContact }) {
  const status = STATUS_BY_ID[row.outreach.status];
  const stage = STAGES[row.stage];
  const fu = row.stage !== "completed" ? followUpText(row.outreach.nextFollowUp, today) : null;
  const phone = row.contact?.phone;
  return (
    <li className={`hb-card${row.due ? " is-due" : ""}`}>
      <button className="hb-card-main" onClick={onOpen}>
        <span className="hb-card-top">
          <span className="hb-card-name">{row.name}</span>
          <Pill tone={stage.tone}>{stage.label}</Pill>
        </span>
        <span className="hb-card-meta">
          {row.city || "City not set"}
          {chainOf(row.name) === "oberoi" && <> · Oberoi Group</>}
          {row.outreach.assignee && <> · {row.outreach.assignee}</>}
          {row.source === "smartx" && <> · from AED SmartX</>}
          {row.source === "manual" && <> · added by team</>}
          {row.source === "form" && <> · typed in the form</>}
        </span>
        <span className="hb-card-status">
          {row.outreach.status !== "not_contacted" && row.stage !== "completed" && <Pill tone={status?.tone}>{status?.label}</Pill>}
          {fu && <span className={`hb-fu tone-${fu.tone}`}>{fu.text}</span>}
          {row.outreach.calls > 0 && <span className="hb-dim">{row.outreach.calls} call{row.outreach.calls > 1 ? "s" : ""}</span>}
          {row.outreach.linkOpens > 0 && row.stage !== "completed" && <span className="hb-dim">opened {row.outreach.linkOpens}×</span>}
          {row.audit && <span className="hb-dim">PREPARED {row.audit.preparedPct}% · {fmtDate(row.audit.at)}</span>}
        </span>
        {(row.smartx || row.needs?.total > 0) && (
          <span className="hb-chips">
            {row.smartx && (
              <span className="hb-chip tone-smartx">
                SmartX · {row.smartx.aeds} AED{row.smartx.aeds === 1 ? "" : "s"}
              </span>
            )}
            {needLabels(row.needs).map((n) => (
              <span key={n.text} className={`hb-chip tone-${n.tone}`}>
                {n.text}
              </span>
            ))}
          </span>
        )}
      </button>
      {/* Tap the person to add or fix their name, number and email. */}
      <button type="button" className={`hb-card-contact hb-contact-btn${row.contact ? "" : " is-missing"}`} onClick={onEditContact}>
        {row.contact ? (
          <>
            <span className="ceo-avatar" aria-hidden="true">{(row.contact.name || "?").trim().slice(0, 1).toUpperCase()}</span>
            <span className="ceo-person">
              <b>{row.contact.name || "Contact"}</b>
              {row.contact.role && <small>{row.contact.role}</small>}
              <em className="tabular">{row.contact.phone ? prettyPhone(row.contact.phone) : row.contact.email || "No number yet"}</em>
            </span>
          </>
        ) : (
          <span className="ceo-person"><b>No contact yet</b></span>
        )}
        <span className="hb-contact-edit">{row.contact ? "Edit" : "Add"}</span>
      </button>
      <div className="hb-card-actions">
        {phone ? (
          <a className="hb-act call" href={`tel:${phone.replace(/[^\d+]/g, "")}`} onClick={onCall}>
            <PhoneIcon /> Call
          </a>
        ) : (
          <button className="hb-act call" onClick={onEditContact}>
            <PhoneIcon /> + Number
          </button>
        )}
        {row.stage !== "completed" && (
          <button className="hb-act wa" onClick={onWhatsApp}>
            <WaIcon /> {row.outreach.status === "not_contacted" ? "WhatsApp" : "Remind"}
          </button>
        )}
        <button className="hb-act log" onClick={onOpen}>
          Log call ›
        </button>
      </div>
    </li>
  );
}

function HotelSheet({ row, focusContact = false, today, caller, smartxOrgs, assignees, link, emailHref, onClose, onSave, onWhatsApp, onCopy }) {
  const o = row.outreach;
  const [status, setStatus] = useState(null);
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState(o.nextFollowUp || "");
  const [followUpTouched, setFollowUpTouched] = useState(false);
  const [assignee, setAssignee] = useState(o.assignee || "");
  const [contact, setContact] = useState({
    contactName: o.contactName || row.contact?.name || "",
    contactPhone: o.contactPhone || row.contact?.phone || "",
    contactEmail: o.contactEmail || row.contact?.email || "",
    contactRole: o.contactRole || row.contact?.role || "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const sheetRef = useRef(null);
  const phoneRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Opened from the contact block: jump straight to the phone box.
    if (focusContact && phoneRef.current) {
      phoneRef.current.focus();
      phoneRef.current.scrollIntoView({ block: "center" });
    } else sheetRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, focusContact]);

  function pickStatus(id) {
    setStatus(id);
    const s = STATUS_BY_ID[id];
    if (!followUpTouched) setFollowUp(s.closes ? "" : s.followUpDays ? addDays(today, s.followUpDays) : followUp);
  }

  const contactChanged =
    contact.contactName !== (o.contactName || row.contact?.name || "") ||
    contact.contactPhone !== (o.contactPhone || row.contact?.phone || "") ||
    contact.contactEmail !== (o.contactEmail || row.contact?.email || "") ||
    contact.contactRole !== (o.contactRole || row.contact?.role || "");

  async function submit(e) {
    e.preventDefault();
    const patch = {};
    if (status) patch.status = status;
    if (note.trim()) patch.note = note.trim();
    if (status || followUpTouched) patch.nextFollowUp = followUp || "";
    if (assignee !== (o.assignee || "")) patch.assignee = assignee;
    if (contactChanged) Object.assign(patch, contact);
    if (!Object.keys(patch).length) {
      setErr("Pick what happened, or add a note.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onSave(patch, status ? `Saved: ${STATUS_BY_ID[status].label}` : "Saved");
      setStatus(null);
      setNote("");
      setFollowUpTouched(false);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  const stage = STAGES[row.stage];
  const phone = contact.contactPhone || row.contact?.phone;

  return (
    <div className="hb-sheet-backdrop" onClick={onClose}>
      <div
        className="hb-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={row.name}
        tabIndex={-1}
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hb-sheet-head">
          <div>
            <h2>{row.name}</h2>
            <p>
              {row.city || "City not set"} · <Pill tone={stage.tone}>{stage.label}</Pill>
            </p>
          </div>
          <button className="hb-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="hb-quick">
          {phone && (
            <a className="hb-act call" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
              <PhoneIcon /> Call
            </a>
          )}
          {row.stage !== "completed" && (
            <>
              <button type="button" className="hb-act wa" onClick={() => onWhatsApp("invite")}>
                <WaIcon /> Send link
              </button>
              <button type="button" className="hb-act" onClick={() => onWhatsApp("reminder")}>
                Reminder
              </button>
            </>
          )}
          <a className="hb-act" href={emailHref}>
            Email
          </a>
          <button type="button" className="hb-act" onClick={onCopy}>
            Copy link
          </button>
        </div>
        <p className="hb-linkline" title={link}>
          Personal link: <span>{link}</span>
        </p>

        <form className="hb-log" onSubmit={submit}>
          <h3>What happened?</h3>
          <div className="hb-status-grid">
            {OUTREACH_STATUSES.filter((s) => s.id !== "not_contacted").map((s) => (
              <button
                type="button"
                key={s.id}
                className={`hb-status tone-${s.tone}${status === s.id ? " is-picked" : ""}${!status && o.status === s.id ? " is-current" : ""}`}
                onClick={() => pickStatus(s.id)}
                aria-pressed={status === s.id}
              >
                {s.label}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional) — who you spoke to, what they said…"
            rows={2}
            maxLength={1000}
          />
          <div className="hb-row2">
            <label>
              Next follow-up
              <input
                type="date"
                value={followUp}
                min={today}
                onChange={(e) => {
                  setFollowUp(e.target.value);
                  setFollowUpTouched(true);
                }}
              />
            </label>
            <label>
              Assigned to
              <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder={caller || "Name"} maxLength={60} list="hb-assignees" />
              <datalist id="hb-assignees">
                {[...new Set([caller, ...assignees].filter(Boolean))].map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </label>
          </div>

          <details className="hb-contact" id="hb-contact-edit" open={focusContact || !row.contact?.phone}>
            <summary>
              Contact {row.contact?.source ? <span className="hb-dim">· {row.contact.source}</span> : <span className="hb-dim">· none yet</span>}
            </summary>
            <div className="hb-row2">
              <label>
                Name
                <input value={contact.contactName} onChange={(e) => setContact({ ...contact, contactName: e.target.value })} maxLength={100} />
              </label>
              <label>
                Role
                <input value={contact.contactRole} onChange={(e) => setContact({ ...contact, contactRole: e.target.value })} placeholder="Security manager…" maxLength={60} />
              </label>
              <label>
                Phone
                <input type="tel" inputMode="tel" ref={phoneRef} value={contact.contactPhone} onChange={(e) => setContact({ ...contact, contactPhone: e.target.value })} placeholder="+91 98765 43210" maxLength={40} />
              </label>
              <label>
                Email
                <input type="email" value={contact.contactEmail} onChange={(e) => setContact({ ...contact, contactEmail: e.target.value })} maxLength={120} />
              </label>
            </div>
          </details>

          {err && <p className="hb-err">{err}</p>}
          <button className="btn btn-primary hb-save" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>

        <AuditBlock row={row} />
        <SmartxBlock row={row} orgs={smartxOrgs} onSave={onSave} />

        {o.history.length > 0 && (
          <section className="hb-block">
            <h3>History</h3>
            <ol className="hb-history">
              {o.history.map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <span className="hb-dim">{fmtDateTime(h.at)}{h.by ? ` · ${h.by}` : ""}</span>
                  <span>
                    {h.status && <strong>{STATUS_BY_ID[h.status]?.label || h.status}</strong>}
                    {h.status && h.note ? " — " : ""}
                    {h.note}
                    {!h.status && !h.note && h.followUp !== undefined && `Follow-up set to ${h.followUp ? fmtDate(h.followUp) : "none"}`}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function UnitsTable({ units, smartx = false }) {
  if (!units?.length) return null;
  return (
    <div className="hb-units">
      {units.map((u, i) => (
        <div className="hb-unit" key={u.id || u.unit || i}>
          <div className="hb-unit-name">
            {smartx ? u.name || [u.brand, u.model].filter(Boolean).join(" ") || "AED" : `AED ${u.unit}${u.model ? ` · ${u.model}` : ""}`}
            {u.serial && <span className="hb-dim"> · SN {u.serial}</span>}
            {smartx && u.site && <span className="hb-dim"> · {u.site}</span>}
          </div>
          <div className="hb-unit-dates">
            <Pill tone={expiryTone(u.padsState)}>Pads {fmtFull((u.padsExpiry || u.padExpiry) && String(u.padsExpiry || u.padExpiry).slice(0, 10))}</Pill>
            <Pill tone={expiryTone(u.batteryState)}>Battery {fmtFull(u.batteryExpiry && String(u.batteryExpiry).slice(0, 10))}</Pill>
          </div>
        </div>
      ))}
    </div>
  );
}

function AuditBlock({ row }) {
  const a = row.audit;
  const o = row.outreach;
  if (!a) {
    return (
      <section className="hb-block">
        <h3>Audit</h3>
        <p className="hb-dim">
          Not submitted yet.
          {o.firstOpenedAt && ` Link opened ${o.linkOpens}× (last ${fmtDateTime(o.lastOpenedAt)}).`}
          {o.startedAt && ` Started the form ${fmtDateTime(o.startedAt)}.`}
          {!o.firstOpenedAt && o.linkSentAt && ` Link sent ${fmtDateTime(o.linkSentAt)} — not opened yet.`}
        </p>
      </section>
    );
  }
  return (
    <section className="hb-block">
      <h3>
        Audit · {fmtDate(a.at)} <Link href={`/report/${a.id}`} className="hb-small-link" target="_blank">Open report ↗</Link>
      </h3>
      <p>
        PREPARED <strong>{a.preparedPct}%</strong> · {a.hasAED ? `${a.aedCount} AED${a.aedCount === 1 ? "" : "s"}` : "No AED installed"}
        {a.name && <> · filled by {a.name}</>}
        {row.auditCount > 1 && <span className="hb-dim"> · {row.auditCount} audits from this hotel</span>}
      </p>
      {!a.hasAED && <p className="hb-opportunity">No AED on site — a new AED is the conversation to have.</p>}
      <UnitsTable units={a.units} />
    </section>
  );
}

function SmartxBlock({ row, orgs, onSave }) {
  const sx = row.smartx;
  const [changing, setChanging] = useState(false);
  const [q, setQ] = useState("");
  const options = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? orgs.filter((o) => o.name.toLowerCase().includes(s)) : orgs).slice(0, 30);
  }, [orgs, q]);
  const [err, setErr] = useState(null);
  const setLink = (id) =>
    onSave({ smartxOrgId: id }, id === "none" ? "Marked: not on SmartX" : id ? "Linked to SmartX" : "SmartX link reset to automatic")
      .then(() => setChanging(false))
      .catch((e) => setErr(e.message));

  return (
    <section className="hb-block">
      <h3>
        AED SmartX
        {orgs.length > 0 && (
          <button type="button" className="hb-small-link" onClick={() => setChanging((c) => !c)}>
            {changing ? "Cancel" : sx ? "Wrong account?" : "Link account"}
          </button>
        )}
      </h3>
      {sx ? (
        <>
          <p>
            <strong>{sx.name}</strong>
            {sx.parent && <span className="hb-dim"> · in the {sx.parent} account</span>}
            {sx.matched === "auto" && sx.score != null && sx.score < 1 && <span className="hb-dim"> · matched by name</span>}
            <br />
            {sx.aeds} AED{sx.aeds === 1 ? "" : "s"}
            {sx.sites != null && ` · ${sx.sites} site${sx.sites === 1 ? "" : "s"}`}
            {sx.lastInspectionAt ? ` · last inspection ${fmtDate(sx.lastInspectionAt)}` : " · no inspections yet"}
            {sx.plan?.name && ` · ${sx.plan.name}${sx.plan.endDate ? ` until ${fmtDate(sx.plan.endDate)}` : ""}`}
          </p>
          <UnitsTable units={sx.units} smartx />
        </>
      ) : (
        <p className="hb-dim">{orgs.length ? "Not a SmartX customer (no matching account)." : "SmartX not connected."}</p>
      )}
      {changing && (
        <div className="hb-orgpick">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SmartX accounts" autoFocus />
          <ul>
            {options.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => setLink(o.id)}>
                  {o.name}
                  {o.parent && <span className="hb-dim"> · {o.parent}</span>}
                  {o.city && <span className="hb-dim"> · {o.city}</span>}
                </button>
              </li>
            ))}
          </ul>
          {err && <p className="hb-err">{err}</p>}
          <div className="hb-orgpick-foot">
            <button type="button" className="hb-link-btn" onClick={() => setLink("none")}>Not on SmartX</button>
            <button type="button" className="hb-link-btn" onClick={() => setLink("")}>Match automatically</button>
          </div>
        </div>
      )}
    </section>
  );
}

function ImportPanel({ caller, onClose, onDone }) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function run(dryRun) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/hotels/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, dryRun, by: caller || null }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Import failed");
      if (dryRun) setPreview(body);
      else onDone(`Contacts saved for ${body.updated} hotel${body.updated === 1 ? "" : "s"}${body.unmatched.length ? ` · ${body.unmatched.length} not matched` : ""}`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Import contacts" onClose={onClose}>
      <p className="hb-dim">
        Paste rows from Excel or Google Sheets: <strong>hotel name</strong>, then contact name, phone and email in any order. Only empty
        contact fields are filled — numbers the team already saved are kept.
      </p>
      <textarea
        rows={8}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPreview(null);
        }}
        placeholder={"Courtyard Pune Hinjewadi\tRahul Sharma\t98765 43210\tsecurity@hotel.com"}
      />
      {preview && (
        <div className="hb-preview">
          <p>
            <strong>{preview.matched.length}</strong> matched{preview.unmatched.length ? `, ${preview.unmatched.length} not found` : ""}.
          </p>
          <ul>
            {preview.matched.slice(0, 12).map((m) => (
              <li key={m.key + m.given}>
                {m.given !== m.hotel ? (
                  <>
                    {m.given} → <strong>{m.hotel}</strong>
                  </>
                ) : (
                  <strong>{m.hotel}</strong>
                )}{" "}
                <span className="hb-dim">{[m.contactName, m.contactPhone, m.contactEmail].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {preview.matched.length > 12 && <li className="hb-dim">…and {preview.matched.length - 12} more</li>}
          </ul>
          {preview.unmatched.length > 0 && <p className="hb-dim">Not found: {preview.unmatched.join(", ")} — add them with “+ Add hotel” first.</p>}
        </div>
      )}
      {err && <p className="hb-err">{err}</p>}
      <div className="hb-modal-actions">
        <button className="btn btn-ghost" onClick={() => run(true)} disabled={busy || !text.trim()}>
          Check
        </button>
        <button className="btn btn-primary" onClick={() => run(false)} disabled={busy || !preview?.matched.length}>
          Save contacts
        </button>
      </div>
    </Modal>
  );
}

function AddHotelPanel({ caller, onClose, onDone }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [err, setErr] = useState(null);
  async function submit(e) {
    e.preventDefault();
    setErr(null);
    const res = await fetch("/api/admin/hotels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, city, by: caller || null }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(body.error || "Couldn't add");
    onDone(`Added ${name.trim()}`);
  }
  return (
    <Modal title="Add a hotel" onClose={onClose}>
      <form onSubmit={submit} className="hb-addform">
        <label>
          Hotel name
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={120} autoFocus />
        </label>
        <label>
          City
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} />
        </label>
        {err && <p className="hb-err">{err}</p>}
        <div className="hb-modal-actions">
          <button className="btn btn-primary" type="submit">
            Add hotel
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="hb-sheet-backdrop" onClick={onClose}>
      <div className="hb-sheet hb-modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="hb-sheet-head">
          <h2>{title}</h2>
          <button className="hb-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

function WaIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="2" />
      <path d="M14 14l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// "+917412000207" / "917412000207" -> "+91 74120 00207"; anything else unchanged.
function prettyPhone(p) {
  const d = String(p).replace(/\D/g, "");
  const local = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 10 ? d : null;
  return local ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : p;
}
