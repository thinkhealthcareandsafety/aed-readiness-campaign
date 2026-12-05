import { redirect } from "next/navigation";
import Link from "next/link";
import { isAdminAuthed } from "@/lib/adminAuth";
import { listSubmissionsFull, getFormSchema } from "@/lib/db";
import { aggregateSubmissions } from "@/lib/genericScoring";
import { barColor } from "@/lib/scoreColor";
import { prizeLabel, prizeRequiresDelivery } from "@/lib/prizes";
import ScoreTrendChart from "@/components/ScoreTrendChart";
import LogoutButton from "./LogoutButton";
import DeleteSubmissionButton from "./DeleteSubmissionButton";
import PosterButton from "./PosterButton";
import { buildHotelBoard } from "@/lib/hotelBoard";

export const dynamic = "force-dynamic";

const WEAKEST_COUNT = 6;
const FIRST_AUDITS = 8;

const pct = (p, m) => (m > 0 ? Math.round((p / m) * 100) : 0);
const band = (v) => (v >= 80 ? { label: "Response-ready", tone: "good" } : v >= 60 ? { label: "On track", tone: "warn" } : { label: "Needs work", tone: "bad" });
const telHref = (p) => `tel:${String(p || "").replace(/[^\d+]/g, "")}`;
const waHref = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`;
};
const prettyPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  const local = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 10 ? d : null;
  return local ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : p;
};
const when = (iso) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function AuditCard({ r, rank }) {
  const score = pct(r.prepared_points, r.prepared_max);
  const b = band(score);
  const label = prizeLabel(r.prize);
  const shipped = prizeRequiresDelivery(r.prize);
  const name = `${r.first_name || ""} ${r.last_name || ""}`.trim();
  return (
    <li className="dsh-audit">
      <div className="dsh-audit-top">
        <div className="dsh-audit-id">
          <h3>{r.hotel}</h3>
          <p>
            {when(r.created_at)}
            {rank ? <> · Rank #{rank}</> : null}
          </p>
        </div>
        <div className={`dsh-score tone-${b.tone}`}>
          <b className="tabular">{score}%</b>
          <span>{b.label}</span>
        </div>
      </div>

      <div className="dsh-person">
        <span className="dsh-avatar" aria-hidden="true">{(name || "?").slice(0, 1).toUpperCase()}</span>
        <span className="dsh-person-text">
          <b>{name || "Name not given"}</b>
          <small>{[r.phone && prettyPhone(r.phone), r.email].filter(Boolean).join(" · ")}</small>
        </span>
      </div>

      <div className="dsh-chips">
        <span className={`dsh-chip ${r.has_aed === "yes" ? "" : "tone-bad"}`}>{r.has_aed === "yes" ? "Has AED" : "No AED on site"}</span>
        {label && <span className="dsh-chip tone-gift">Gift: {label}</span>}
        {shipped &&
          (r.delivery_submitted_at ? (
            <span className="dsh-chip tone-good" title={`${r.delivery_address1}${r.delivery_address2 ? ", " + r.delivery_address2 : ""}, ${r.delivery_city}, ${r.delivery_state} ${r.delivery_postal_code}`}>
              Address received
            </span>
          ) : (
            <span className="dsh-chip tone-warn">Awaiting address</span>
          ))}
      </div>

      <div className="dsh-actions">
        <Link href={`/report/${r.id}`} className="dsh-act primary">
          Open report
        </Link>
        {r.phone && (
          <a href={telHref(r.phone)} className="dsh-act">
            Call
          </a>
        )}
        {r.phone && (
          <a href={waHref(r.phone)} target="_blank" rel="noopener noreferrer" className="dsh-act wa">
            WhatsApp
          </a>
        )}
      </div>
      <PosterButton id={r.id} hotel={r.hotel} score={r.has_aed === "no" ? null : score} />
      <div className="dsh-delete">
        <DeleteSubmissionButton id={r.id} label={r.hotel || name} />
      </div>
    </li>
  );
}

export default async function AdminPage() {
  const authed = await isAdminAuthed();
  if (!authed) redirect("/admin/login");

  const [schema, submissions, board] = await Promise.all([
    getFormSchema(),
    listSubmissionsFull(),
    buildHotelBoard().catch((err) => {
      console.error("Hotel board failed:", err);
      return null;
    }),
  ]);
  const agg = aggregateSubmissions(schema, submissions);
  const rows = submissions; // newest first
  const rankOf = new Map(agg.hotelLeaderboard.map((h, i) => [h.hotel, i + 1]));
  const k = board?.kpis;

  return (
    <div className="admin-page dsh">
      <header className="dsh-head">
        <div>
          <h1>Dashboard</h1>
          <p>AED Readiness Campaign</p>
        </div>
        <div className="dsh-head-actions">
          <Link href="/admin/hotels" className="btn btn-primary">Calling list &rarr;</Link>
          <Link href="/admin/builder" className="btn btn-ghost">Edit form</Link>
          <LogoutButton />
        </div>
      </header>

      <section className="dsh-summary">
        <Link href="/admin/hotels" className="dsh-goal">
          <p className="dsh-goal-line">
            <strong className="tabular">{k ? k.completed : rows.length}</strong>
            {k ? <> of <span className="tabular">{k.total}</span> hotels done</> : <> audits received</>}
          </p>
          {k && (
            <>
              <div className="dsh-bar"><i style={{ width: `${Math.max(k.completedPct, k.completed ? 2 : 0)}%` }} /></div>
              <p className="dsh-goal-sub">
                {k.daysLeft > 0 ? `${k.daysLeft} days left · need ${k.perDayNeeded}/day` : "Campaign ended"} · {k.salesLeads} sales lead{k.salesLeads === 1 ? "" : "s"}
              </p>
            </>
          )}
        </Link>
        <div className="dsh-kpis">
          <div className="dsh-kpi">
            <b className="tabular" style={{ color: rows.length ? barColor(agg.overview.avgPreparedPct) : undefined }}>{rows.length ? `${agg.overview.avgPreparedPct}%` : "–"}</b>
            <span>Avg readiness score</span>
          </div>
          <div className="dsh-kpi">
            <b className="tabular">{rows.length ? `${agg.overview.aedInstalledCount}/${agg.overview.count}` : "–"}</b>
            <span>Properties with an AED</span>
          </div>
          <div className="dsh-kpi">
            <b className="tabular">{agg.overview.certificateCount}</b>
            <span>Certificates issued</span>
          </div>
        </div>
      </section>

      <section className="dsh-section">
        <div className="dsh-section-head">
          <h2>Latest audits</h2>
          <span className="dsh-count">{rows.length} received</span>
        </div>
        {rows.length === 0 ? (
          <div className="dsh-empty">No audits yet. They appear here the moment a hotel submits.</div>
        ) : (
          <>
            <ul className="dsh-audits">
              {rows.slice(0, FIRST_AUDITS).map((r) => (
                <AuditCard key={r.id} r={r} rank={rankOf.get(r.hotel)} />
              ))}
            </ul>
            {rows.length > FIRST_AUDITS && (
              <details className="dsh-more">
                <summary>Show all {rows.length} audits</summary>
                <ul className="dsh-audits">
                  {rows.slice(FIRST_AUDITS).map((r) => (
                    <AuditCard key={r.id} r={r} rank={rankOf.get(r.hotel)} />
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      {rows.length > 0 && (
        <section className="dsh-section">
          <div className="dsh-section-head">
            <h2>Where hotels fall short</h2>
            <span className="dsh-count">what to sell and train next</span>
          </div>
          <div className="dsh-insights">
            <div className="dsh-card">
              <h3>Weakest checks</h3>
              <ol className="dsh-bars">
                {agg.weakestQuestions.slice(0, WEAKEST_COUNT).map((q) => (
                  <li key={q.label}>
                    <div className="dsh-bar-row">
                      <span>{q.label}</span>
                      <b className="tabular" style={{ color: barColor(q.avgPct) }}>{q.avgPct}%</b>
                    </div>
                    <div className="dsh-track"><i style={{ width: `${Math.max(q.avgPct, 2)}%`, background: barColor(q.avgPct) }} /></div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="dsh-card">
              <h3>Score by section</h3>
              <ol className="dsh-bars">
                {[...agg.sectionAverages].sort((a, b) => a.avgPct - b.avgPct).map((s) => (
                  <li key={s.title}>
                    <div className="dsh-bar-row">
                      <span>{s.title}</span>
                      <b className="tabular" style={{ color: barColor(s.avgPct) }}>{s.avgPct}%</b>
                    </div>
                    <div className="dsh-track"><i style={{ width: `${Math.max(s.avgPct, 2)}%`, background: barColor(s.avgPct) }} /></div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          {agg.scoreTrend.length >= 2 && (
            <details className="dsh-more">
              <summary>Average score over time</summary>
              <div className="dsh-card" style={{ marginTop: 10 }}>
                <ScoreTrendChart data={agg.scoreTrend} />
              </div>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
