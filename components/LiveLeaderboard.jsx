"use client";
// Landing-page leaderboard of properties that completed the audit. Polls the
// public API so a new submission slides in without a reload, and keeps an
// open "your hotel" slot so a visitor sees exactly where they would land.
import { useEffect, useRef, useState } from "react";

const POLL_MS = 30_000;
const MEDAL = ["#c9a25a", "#9aa4ad", "#b87a4b"];

function ago(iso, now) {
  if (!iso) return "";
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export default function LiveLeaderboard({ onStart, chain = "marriott" }) {
  const [data, setData] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [fresh, setFresh] = useState(() => new Set());
  const seen = useRef(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/leaderboard?chain=${chain}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (!alive) return;
          const names = new Set((d.rows || []).map((r) => r.hotel));
          if (seen.current) {
            const added = [...names].filter((n) => !seen.current.has(n));
            if (added.length) {
              setFresh(new Set(added));
              setTimeout(() => alive && setFresh(new Set()), 8000);
            }
          }
          seen.current = names;
          setData(d);
          setFetchedAt(Date.now());
        })
        .catch(() => alive && setData((cur) => cur || { rows: [], totals: { properties: 0, aeds: 0, certificates: 0 } }));
    load();
    const poll = setInterval(load, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [chain]);

  const rows = data?.rows || [];
  const totals = data?.totals || { properties: 0, aeds: 0, certificates: 0 };
  const latest = [...rows].sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const secs = fetchedAt && now ? Math.max(0, Math.round((now - fetchedAt) / 1000)) : 0;
  const openRank = rows.length + 1;
  // Until enough hotels have finished, small totals ("1 property audited")
  // undersell the campaign. Show true campaign facts instead; real totals
  // take over from 10 audits on. Never invented numbers.
  const early = totals.properties < 10;
  const t = now || fetchedAt;
  const daysLeft = totals.endsOn && t ? Math.ceil((Date.parse(`${totals.endsOn}T23:59:59+05:30`) - t) / 86400000) : null;

  return (
    <section className="lb" id="leaderboard" aria-labelledby="lb-title">
      <div className="lb-inner">
        <div className="lb-head">
          <span className="lb-live">
            <i aria-hidden="true" />
            Live{data ? <span className="lb-live-ago"> · updated {secs < 5 ? "now" : `${secs}s ago`}</span> : null}
          </span>
          <h2 id="lb-title" className="lb-title">
            Where does <em>your hotel</em> rank?
          </h2>
          <p className="lb-sub">
            Hotels across India are checking every AED they own. Finish your audit in about 5 minutes and see your rank the moment you submit.
          </p>
          {latest && (
            <p className="lb-latest" key={latest.hotel}>
              <span className="lb-latest-dot" aria-hidden="true" />
              Latest: <strong>{latest.hotel}</strong> completed their audit · {ago(latest.at, now || fetchedAt)}
            </p>
          )}
        </div>

        {early ? (
          <div className="lb-stats">
            <div><b>{totals.invitedText || "–"}</b><span>{totals.invitedWhat || "premium hotels in the campaign"}</span></div>
            {daysLeft > 0 ? (
              <div><b>{daysLeft}</b><span>{daysLeft === 1 ? "day left to take part" : "days left to take part"}</span></div>
            ) : (
              <div><b>5 min</b><span>to finish the audit</span></div>
            )}
            <div><b>Free</b><span>report, certificate &amp; gift</span></div>
          </div>
        ) : (
          <div className="lb-stats">
            <div><b>{totals.properties}</b><span>properties audited</span></div>
            <div><b>{totals.aeds}</b><span>AEDs checked</span></div>
            <div><b>{totals.certificates}</b><span>certificates issued</span></div>
          </div>
        )}

        <ol className="lb-list">
          {data == null &&
            [0, 1, 2].map((i) => <li key={i} className="lb-row is-loading" aria-hidden="true"><span className="lb-skel" /></li>)}
          {rows.map((r, i) => (
            <li key={r.hotel} className={`lb-row band-${r.band}${fresh.has(r.hotel) ? " is-fresh" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
              <span className="lb-rank" style={r.rank <= 3 ? { background: MEDAL[r.rank - 1], color: "#fff", borderColor: "transparent" } : undefined}>
                {r.rank}
              </span>
              <span className="lb-name">
                <strong>
                  {r.hotel}
                  {r.rank === 1 && <span className="lb-lead">Leading</span>}
                  {fresh.has(r.hotel) && <span className="lb-new">Just joined</span>}
                </strong>
                <small>{[r.city, r.aeds ? `${r.aeds} AED${r.aeds === 1 ? "" : "s"} checked` : null, ago(r.at, now || fetchedAt)].filter(Boolean).join(" · ")}</small>
              </span>
              <span className="lb-score">
                {r.pct != null && <b>{r.pct}%</b>}
                <em className={`lb-band band-${r.band}`}>{r.bandLabel}</em>
              </span>
              {r.pct != null && <span className="lb-bar" style={{ "--w": `${r.pct}%`, animationDelay: `${300 + i * 70}ms` }} aria-hidden="true" />}
            </li>
          ))}
          {data != null && (
            <li className="lb-row is-you">
              <span className="lb-rank">?</span>
              <span className="lb-name">
                <strong>Your hotel</strong>
                <small>{rows.length ? `Rank #${openRank} is open. Could you take #1?` : "Be the first name on the board."}</small>
              </span>
              <a href="#audit" onClick={onStart} className="btn btn-primary lb-join">
                Find my rank <span aria-hidden="true">→</span>
              </a>
            </li>
          )}
        </ol>
        <p className="lb-note">Ranked by PREPARED readiness score, highest first. Your score stays private until you submit.</p>
      </div>
    </section>
  );
}
