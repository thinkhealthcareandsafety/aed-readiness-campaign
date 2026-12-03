"use client";
// Landing-page leaderboard of properties that completed the audit. Polls the
// public API so a new submission appears within a minute without a reload.
import { useEffect, useState } from "react";

const POLL_MS = 45_000;
const MIN_ROWS = 3;

function ago(iso) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

const MEDAL = ["#c9a25a", "#a9b1b8", "#b87a4b"];

export default function LiveLeaderboard({ onStart }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/leaderboard", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setData(d))
        .catch(() => alive && setData((cur) => cur || { rows: [], totals: { properties: 0, aeds: 0, certificates: 0 } }));
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const rows = data?.rows || [];
  const totals = data?.totals || { properties: 0, aeds: 0, certificates: 0 };
  const open = Math.max(0, MIN_ROWS - rows.length);

  return (
    <section className="lb" aria-labelledby="lb-title">
      <div className="lb-inner">
        <div className="lb-head">
          <span className="lb-live"><i aria-hidden="true" />Live</span>
          <h2 id="lb-title" className="lb-title">Readiness leaderboard</h2>
          <p className="lb-sub">Properties that have completed their AED Readiness Audit. Updated as audits come in.</p>
        </div>

        <div className="lb-stats">
          <div><b>{data ? totals.properties : "–"}</b><span>{totals.properties === 1 ? "property audited" : "properties audited"}</span></div>
          <div><b>{data ? totals.aeds : "–"}</b><span>{totals.aeds === 1 ? "AED checked" : "AEDs checked"}</span></div>
          <div><b>{data ? totals.certificates : "–"}</b><span>{totals.certificates === 1 ? "certificate issued" : "certificates issued"}</span></div>
        </div>

        <ol className="lb-list">
          {data == null &&
            [0, 1, 2].map((i) => <li key={i} className="lb-row is-loading" aria-hidden="true"><span className="lb-skel" /></li>)}
          {rows.map((r) => (
            <li key={r.rank + r.hotel} className={`lb-row band-${r.band}`}>
              <span className="lb-rank" style={r.rank <= 3 && r.pct != null ? { background: MEDAL[r.rank - 1], color: "#fff", borderColor: "transparent" } : undefined}>
                {r.rank}
              </span>
              <span className="lb-name">
                <strong>{r.hotel}</strong>
                <small>
                  {[r.city, r.aeds ? `${r.aeds} AED${r.aeds === 1 ? "" : "s"} checked` : null, ago(r.at)].filter(Boolean).join(" · ")}
                </small>
              </span>
              <span className="lb-score">
                {r.pct != null && <b>{r.pct}%</b>}
                <em className={`lb-band band-${r.band}`}>{r.bandLabel}</em>
              </span>
              {r.pct != null && <span className="lb-bar" style={{ "--w": `${r.pct}%` }} aria-hidden="true" />}
            </li>
          ))}
          {data != null &&
            Array.from({ length: open }, (_, i) => (
              <li key={`open-${i}`} className="lb-row is-open">
                <span className="lb-rank">{rows.length + i + 1}</span>
                <span className="lb-name">
                  <strong>Your property here</strong>
                  <small>Complete the audit to join the leaderboard</small>
                </span>
                {i === 0 && (
                  <a href="#audit" onClick={onStart} className="btn btn-primary lb-join">
                    Join now
                  </a>
                )}
              </li>
            ))}
        </ol>
        <p className="lb-note">Ranked by PREPARED readiness score, highest first.</p>
      </div>
    </section>
  );
}
