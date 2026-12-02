"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

// A calm, touch-first date picker for the expiry dates (and any other date
// question). Expiry labels are years away, so the year and month are one tap
// each instead of paging month by month through a native calendar.
// Value in and out is "YYYY-MM-DD", same as the native <input type="date">
// it replaces, so nothing downstream changes.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const pad = (n) => String(n).padStart(2, "0");
const toIso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

function parse(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return null;
  return { y: +m[1], m: +m[2] - 1, d: +m[3] };
}

export function formatDateLong(value) {
  const p = parse(value);
  if (!p) return "";
  return `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}`;
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M8 14h2M14 14h2M8 17.2h2" />
    </svg>
  );
}

function Sheet({ title, value, onDone, onClose, minYear, maxYear }) {
  const today = new Date();
  const start = parse(value) || { y: today.getFullYear(), m: today.getMonth(), d: null };
  const [y, setY] = useState(start.y);
  const [m, setM] = useState(start.m);
  const [d, setD] = useState(start.d);
  const yearsRef = useRef(null);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // Keep the chosen year chip in view.
  useEffect(() => {
    const el = yearsRef.current?.querySelector(".dp-year.is-on");
    el?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [y]);

  const years = useMemo(() => Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i), [minYear, maxYear]);
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7; // Monday first
  const total = daysIn(y, m);
  const day = d && d <= total ? d : null;
  const isToday = (n) => y === today.getFullYear() && m === today.getMonth() && n === today.getDate();

  function shiftMonth(delta) {
    let nm = m + delta;
    let ny = y;
    if (nm < 0) { nm = 11; ny -= 1; }
    if (nm > 11) { nm = 0; ny += 1; }
    if (ny < minYear || ny > maxYear) return;
    setM(nm);
    setY(ny);
  }

  return createPortal(
    <div className="dp-backdrop" onClick={onClose} role="presentation">
      <div className="dp-sheet" role="dialog" aria-modal="true" aria-label={title || "Choose a date"} onClick={(e) => e.stopPropagation()}>
        <div className="dp-grab" aria-hidden="true" />
        <div className="dp-head">
          {title && <p className="dp-title">{title}</p>}
          <p className="dp-value">{day ? `${day} ${MONTHS[m]} ${y}` : `${MONTHS[m]} ${y}`}</p>
        </div>

        <div className="dp-years" ref={yearsRef} role="listbox" aria-label="Year">
          {years.map((yr) => (
            <button key={yr} type="button" role="option" aria-selected={yr === y} className={`dp-year${yr === y ? " is-on" : ""}`} onClick={() => setY(yr)}>
              {yr}
            </button>
          ))}
        </div>

        <div className="dp-months" role="listbox" aria-label="Month">
          {MONTHS.map((name, i) => (
            <button key={name} type="button" role="option" aria-selected={i === m} className={`dp-month${i === m ? " is-on" : ""}`} onClick={() => setM(i)}>
              {name.slice(0, 3)}
            </button>
          ))}
        </div>

        <div className="dp-cal">
          <div className="dp-cal-nav">
            <button type="button" className="dp-nav" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <span>{MONTHS[m]} {y}</span>
            <button type="button" className="dp-nav" onClick={() => shiftMonth(1)} aria-label="Next month">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
          <div className="dp-grid" role="grid">
            {WEEKDAYS.map((w) => (
              <span key={w} className="dp-dow">{w}</span>
            ))}
            {Array.from({ length: firstDow }, (_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                className={`dp-day${n === day ? " is-on" : ""}${isToday(n) ? " is-today" : ""}`}
                onClick={() => setD(n)}
                aria-label={`${n} ${MONTHS[m]} ${y}`}
                aria-pressed={n === day}
              >
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="dp-eom" onClick={() => setD(total)}>
            Label shows only month and year? Use the last day ({total} {MONTHS[m].slice(0, 3)})
          </button>
        </div>

        <div className="dp-foot">
          <button type="button" className="dp-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="dp-done" disabled={!day} onClick={() => onDone(toIso(y, m, day))}>
            {day ? `Set ${day} ${MONTHS[m].slice(0, 3)} ${y}` : "Pick a day"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function DatePicker({ value, onChange, title, ariaLabelledby, minYear, maxYear }) {
  const [open, setOpen] = useState(false);
  const now = new Date().getFullYear();
  const lo = minYear ?? now - 6;
  const hi = maxYear ?? now + 10;
  const shown = formatDateLong(value);
  return (
    <>
      <button
        type="button"
        className={`dp-trigger${shown ? " has-value" : ""}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-labelledby={ariaLabelledby}
      >
        <span className="dp-trigger-icon">
          <CalendarIcon />
        </span>
        <span className="dp-trigger-text">{shown || "Choose date"}</span>
        <span className="dp-trigger-cta">{shown ? "Change" : "Select"}</span>
      </button>
      {open && (
        <Sheet
          title={title}
          value={value}
          minYear={lo}
          maxYear={hi}
          onClose={() => setOpen(false)}
          onDone={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
