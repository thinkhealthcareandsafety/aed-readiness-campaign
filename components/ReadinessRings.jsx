"use client";

import { useState } from "react";
import Link from "next/link";
import { readinessByState } from "@/lib/readiness";

// Arc length to draw: nothing at 0, and never so short it reads as a dot.
const arc = (v) => (v > 0 ? Math.max(v, 6) : 0);

// One progress ring. `value` 0–100; animates from empty on first paint.
function Ring({ value, size = 120, stroke = 12, tone = "accent", children, label }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className="rr-ring" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="rr-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        {v > 0 && <circle
          className={`rr-arc rr-${tone}`}
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={c}
          style={{ "--rr-c": c, strokeDashoffset: c * (1 - arc(v) / 100) }}
        />}
      </svg>
      <div className="rr-center">{children}</div>
    </div>
  );
}

// Two rings, one inside the other: audits done (outer) and contact score (inner).
function DoubleRing({ done, contact, size = 76, label }) {
  const outer = 8, gap = 3, inner = 6;
  const ro = (size - outer) / 2, ri = ro - outer / 2 - gap - inner / 2;
  const co = 2 * Math.PI * ro, ci = 2 * Math.PI * ri;
  const clamp = (x) => Math.max(0, Math.min(100, x || 0));
  return (
    <div className="rr-ring" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="rr-track" cx={size / 2} cy={size / 2} r={ro} strokeWidth={outer} />
        {clamp(done) > 0 && <circle className="rr-arc rr-accent" cx={size / 2} cy={size / 2} r={ro} strokeWidth={outer} strokeDasharray={co} style={{ "--rr-c": co, strokeDashoffset: co * (1 - arc(clamp(done)) / 100) }} />}
        <circle className="rr-track" cx={size / 2} cy={size / 2} r={ri} strokeWidth={inner} />
        {clamp(contact) > 0 && <circle className="rr-arc rr-structure" cx={size / 2} cy={size / 2} r={ri} strokeWidth={inner} strokeDasharray={ci} style={{ "--rr-c": ci, strokeDashoffset: ci * (1 - arc(clamp(contact)) / 100) }} />}
      </svg>
      <div className={`rr-center rr-center-sm${clamp(done) ? "" : " is-zero"}`}>
        <b className="tabular">{clamp(done)}%</b>
      </div>
    </div>
  );
}

// Campaign progress at a glance: overall audits, overall contact score, and
// one double ring per state. Tapping a state filters the list below to it.
export default function ReadinessRings({ rows, activeState, onPickState, goalLine }) {
  const { overall, states } = readinessByState(rows);
  const [allStates, setAllStates] = useState(false);
  return (
    <section className="rr" aria-label="Campaign progress by state">
      <div className="rr-top">
        <div className="rr-card rr-card-main">
          <Ring value={overall.donePct} size={132} stroke={13} tone="accent" label={`${overall.donePct}% of hotels completed the audit`}>
            <b className="tabular">{overall.donePct}%</b>
            <span>audits</span>
          </Ring>
          <div className="rr-card-text">
            <p className="rr-kicker">Audits completed</p>
            <p className="rr-big">
              <strong className="tabular">{overall.done}</strong> of <span className="tabular">{overall.total}</span> hotels
            </p>
            {goalLine && <p className="rr-sub">{goalLine}</p>}
          </div>
        </div>
        <Link href="/admin/missing" className="rr-card rr-card-main rr-card-link">
          <Ring value={overall.contactPct} size={132} stroke={13} tone="structure" label={`Contact score ${overall.contactPct} out of 100`}>
            <b className="tabular">{overall.contactPct}</b>
            <span>out of 100</span>
          </Ring>
          <div className="rr-card-text">
            <p className="rr-kicker">Contact details</p>
            <p className="rr-big">
              <strong className="tabular">{overall.withPhone}</strong> of <span className="tabular">{overall.total}</span> have a number
            </p>
            <p className="rr-sub">
              {overall.missingPhone > 0 ? (
                <span className="rr-cta">Fill {overall.missingPhone} missing →</span>
              ) : (
                "Every hotel has a number"
              )}
            </p>
          </div>
        </Link>
      </div>

      <div className="rr-states-head">
        <p className="rr-kicker">By state</p>
        <p className="rr-legend">
          <i className="rr-dot rr-accent" /> Audits done <i className="rr-dot rr-structure" /> Contact score
          <button type="button" className="rr-more" onClick={() => setAllStates((x) => !x)} aria-expanded={allStates} aria-controls="rr-states">
            {allStates ? "Show less" : `See all ${states.length} states`}
          </button>
          {activeState && (
            <button type="button" className="rr-clear" onClick={() => onPickState("")}>
              Show all states
            </button>
          )}
        </p>
      </div>
      <div className={`rr-states${allStates ? " is-open" : ""}`} role="group" aria-label="States" id="rr-states">
        {states.map((s) => {
          const on = activeState === s.state;
          return (
            <button
              type="button"
              key={s.state}
              className={`rr-state${on ? " is-on" : ""}${activeState && !on ? " is-dim" : ""}`}
              onClick={() => onPickState(on ? "" : s.state)}
              aria-pressed={on}
              title={`${s.state}: ${s.done} of ${s.total} audits done, ${s.withPhone} of ${s.total} have a number`}
            >
              <DoubleRing done={s.donePct} contact={s.contactPct} label={`${s.state}: ${s.donePct}% audits done, contact score ${s.contactPct}`} />
              <span className="rr-state-name">{s.state}</span>
              <span className="rr-state-meta tabular">
                {s.done}/{s.total} done
              </span>
              <span className={`rr-state-meta tabular${s.missingPhone ? " rr-miss" : ""}`}>
                {s.missingPhone ? `${s.missingPhone} no number` : "All numbers"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
