"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { stateOf } from "@/lib/cityState";
import { chainOf, CHAINS } from "@/lib/hotels";
import { readinessByState } from "@/lib/readiness";

// Fill-in-the-gaps page: every hotel still missing a number (or email),
// grouped by state and city, with quick fields to add whatever you get on
// the spot — at the hotel's front desk, on a call, from a card. Nothing is
// required; each hotel saves on its own.

const CALLER_KEY = "aed-caller-name";
const VIEWS = [
  { id: "phone", label: "No number", test: (r) => !r.contact?.phone },
  { id: "email", label: "No email", test: (r) => !r.contact?.email },
  { id: "any", label: "Incomplete", test: (r) => !r.contact?.phone || !r.contact?.email || !r.contact?.name },
];

function HotelForm({ row, by, onSaved }) {
  const c = row.contact || {};
  const start = { contactName: c.name || "", contactRole: c.role || "", contactPhone: c.phone || "", contactEmail: c.email || "" };
  const [form, setForm] = useState(start);
  const [status, setStatus] = useState(null); // null | "saving" | "saved" | error text
  const changed = Object.keys(start).some((k) => form[k].trim() !== start[k]);
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (status && status !== "saving") setStatus(null);
  };

  async function save(e) {
    e.preventDefault();
    if (!changed || status === "saving") return;
    setStatus("saving");
    const patch = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
    if (row.source !== "campaign") patch.name = row.name;
    try {
      const res = await fetch(`/api/admin/hotels/${encodeURIComponent(row.key)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...patch, by: by || null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Couldn't save");
      setStatus("saved");
      onSaved(row.key, body.outreach);
    } catch (err) {
      setStatus(err.message);
    }
  }

  const saved = status === "saved" && !changed;
  const err = status && !["saving", "saved"].includes(status) ? status : null;
  const id = (k) => `mc-${row.key}-${k}`;
  return (
    <form className={`mc-card${saved ? " is-saved" : ""}`} onSubmit={save}>
      <div className="mc-card-head">
        <div className="mc-hotel">
          <h3>{row.name}</h3>
          <p>{[row.city, row.stage === "completed" ? "Audit done" : null].filter(Boolean).join(" · ")}</p>
        </div>
        {saved ? <span className="mc-badge good">✓ Saved</span> : <Have c={c} />}
      </div>
      <div className="mc-fields">
        <label htmlFor={id("phone")} className="mc-field mc-phone">
          <span>Phone</span>
          <input id={id("phone")} type="tel" inputMode="tel" autoComplete="off" placeholder="Add phone number" value={form.contactPhone} onChange={set("contactPhone")} />
        </label>
        <label htmlFor={id("name")} className="mc-field">
          <span>Name</span>
          <input id={id("name")} autoComplete="off" autoCapitalize="words" placeholder="Who you spoke to" value={form.contactName} onChange={set("contactName")} />
        </label>
        <label htmlFor={id("role")} className="mc-field">
          <span>Role</span>
          <input id={id("role")} autoComplete="off" placeholder="e.g. Security Manager" value={form.contactRole} onChange={set("contactRole")} />
        </label>
        <label htmlFor={id("email")} className="mc-field">
          <span>Email</span>
          <input id={id("email")} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" placeholder="Add email" value={form.contactEmail} onChange={set("contactEmail")} />
        </label>
      </div>
      <div className="mc-actions">
        {err && <p className="mc-err" role="alert">{err}</p>}
        {form.contactPhone.replace(/\D/g, "").length >= 8 && (
          <a className="mc-call" href={`tel:${form.contactPhone.replace(/[^\d+]/g, "")}`}>Call</a>
        )}
        <button type="submit" className="btn btn-primary mc-save" disabled={!changed || status === "saving"}>
          {status === "saving" ? "Saving…" : saved ? "Saved" : "Save"}
        </button>
      </div>
    </form>
  );
}

function Have({ c }) {
  const have = [c.name && "name", c.email && "email", c.phone && "number"].filter(Boolean);
  if (!have.length) return <span className="mc-badge">Nothing yet</span>;
  return <span className="mc-badge info">Has {have.join(" + ")}</span>;
}

export default function MissingContacts() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState("phone");
  const [group, setGroup] = useState("");
  const [state, setState] = useState("");
  const [query, setQuery] = useState("");
  const [by, setBy] = useState("");
  // Hotels saved this visit stay on screen (ticked) instead of vanishing mid-entry.
  const [keep, setKeep] = useState(() => new Set());

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of a browser-only value after mount
      setBy(localStorage.getItem(CALLER_KEY) || "");
    } catch {
      // no storage
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/hotels", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(`Couldn't load hotels (${res.status})`);
      setData(await res.json());
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load();
  }, [load]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const scoped = useMemo(() => (group ? rows.filter((r) => chainOf(r.name) === group) : rows), [rows, group]);
  const { overall } = useMemo(() => readinessByState(scoped), [scoped]);
  const test = (VIEWS.find((v) => v.id === view) || VIEWS[0]).test;
  const states = useMemo(() => {
    const m = new Map();
    for (const r of scoped) if (test(r)) m.set(stateOf(r.city), (m.get(stateOf(r.city)) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [scoped, test]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped
      .filter((r) => (test(r) || keep.has(r.key)) && (!state || stateOf(r.city) === state))
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.city || "").toLowerCase().includes(q) || stateOf(r.city).toLowerCase().includes(q))
      .sort((a, b) => stateOf(a.city).localeCompare(stateOf(b.city)) || (a.city || "").localeCompare(b.city || "") || a.name.localeCompare(b.name));
  }, [scoped, test, keep, state, query]);

  const grouped = useMemo(() => {
    const out = [];
    for (const r of list) {
      const s = stateOf(r.city);
      if (!out.length || out[out.length - 1].state !== s) out.push({ state: s, rows: [] });
      out[out.length - 1].rows.push(r);
    }
    return out;
  }, [list]);

  function onSaved(key, outreach) {
    setKeep((k) => new Set(k).add(key));
    setData((d) =>
      d && {
        ...d,
        rows: d.rows.map((r) =>
          r.key === key
            ? {
                ...r,
                outreach,
                contact: { ...(r.contact || {}), name: outreach.contactName, phone: outreach.contactPhone, email: outreach.contactEmail, role: outreach.contactRole, source: "Saved by team" },
              }
            : r
        ),
      }
    );
  }

  const left = scoped.filter(test).length;

  return (
    <div className="hb-page mc-page">
      <header className="hb-header">
        <div className="hb-header-left">
          <Link href="/admin/hotels" className="hb-back" aria-label="Back to calling list">←</Link>
          <div>
            <h1>Missing contact details</h1>
            <p>Add what you get, all fields optional</p>
          </div>
        </div>
      </header>

      {!data ? (
        error ? (
          <div className="hb-alert bad">{error} <button className="hb-link-btn" onClick={load}>Try again</button></div>
        ) : (
          <div className="hb-skeleton" aria-busy="true"><div /><div /><div /></div>
        )
      ) : (
        <>
          <section className="mc-hero" aria-label="Contact progress">
            <div className="mc-hero-num">
              <strong className="tabular">{overall.withPhone}</strong>
              <span>of {overall.total} hotels have a number</span>
            </div>
            <div className="mc-bar" role="progressbar" aria-valuenow={overall.total ? Math.round((overall.withPhone / overall.total) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${overall.total ? (overall.withPhone / overall.total) * 100 : 0}%` }} />
            </div>
            <p className="mc-hero-sub">
              Contact score <b className="tabular">{overall.contactPct}</b>/100 · <b className="tabular">{left}</b> {VIEWS.find((v) => v.id === view).label.toLowerCase()}
            </p>
          </section>

          <div className="mc-controls">
            <div className="mc-seg" role="tablist" aria-label="Show hotels with">
              {VIEWS.map((v) => (
                <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? "is-on" : ""} onClick={() => { setView(v.id); setState(""); }}>
                  {v.label} <span className="tabular">{scoped.filter(v.test).length}</span>
                </button>
              ))}
            </div>
            <div className="mc-row">
              <input type="search" className="mc-search" placeholder="Search hotels" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search hotel or city" />
              <select value={group} onChange={(e) => { setGroup(e.target.value); setState(""); }} aria-label="Hotel group">
                <option value="">All groups</option>
                {Object.values(CHAINS).map((c) => <option key={c.id} value={c.id}>{c.group}</option>)}
              </select>
            </div>
            <div className="mc-chips" role="group" aria-label="States">
              <button className={!state ? "is-on" : ""} onClick={() => setState("")}>All states</button>
              {states.map(([s, n]) => (
                <button key={s} className={state === s ? "is-on" : ""} onClick={() => setState(state === s ? "" : s)}>
                  {s} <span className="tabular">{n}</span>
                </button>
              ))}
            </div>
          </div>

          {!list.length ? (
            <div className="mc-empty">
              <p className="mc-empty-big">All caught up</p>
              <p>No hotels here are missing this. Try another filter.</p>
            </div>
          ) : (
            grouped.map((g) => (
              <section key={g.state} className="mc-group">
                <h2 className="mc-group-head">
                  {g.state} <span className="tabular">{g.rows.length}</span>
                </h2>
                <div className="mc-grid">
                  {g.rows.map((r) => (
                    <HotelForm key={r.key} row={r} by={by || "Admin"} onSaved={onSaved} />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
