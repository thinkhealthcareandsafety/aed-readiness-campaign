"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatReportDate } from "@/lib/formatDate";
import PrintButton from "./PrintButton";
import { chainOf } from "@/lib/hotels";
import DeliveryAddressCard from "./DeliveryAddressCard";
import PosterShare from "@/components/PosterShare";

const RING_CIRCUMFERENCE = 326.7;
const SCORE_ANIM_MS = 1300;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

// The score ring and category bars used to just appear at their final
// value — instant, with nothing marking the moment as a payoff, even
// though this is the one screen the entire audit exists to produce. This
// sweeps the ring and counts the numbers up on mount, then reveals the
// category bars staggered right after, so the score reads as *earned*
// rather than stated. Skips straight to final values for anyone who's
// asked the OS for reduced motion, same convention as the rest of this
// stylesheet (see the prefers-reduced-motion blocks in globals.css).
function useScoreRingAnimation(targetPct, targetPoints) {
  const [progress, setProgress] = useState(0); // drives the two count-up numbers
  const [revealed, setRevealed] = useState(false); // flips once, triggers the ring's own CSS sweep
  const [barsVisible, setBarsVisible] = useState(false); // cascades in only once the ring/count finishes
  const rafRef = useRef(null);

  useEffect(() => {
    const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      const frame = requestAnimationFrame(() => {
        setProgress(1);
        setRevealed(true);
        setBarsVisible(true);
      });
      return () => cancelAnimationFrame(frame);
    }
    // Flipped on the next frame rather than immediately, so the browser
    // paints the ring at its 0% starting offset first — flipping it in the
    // same tick as mount can get batched into the same paint, leaving the
    // CSS transition with nothing to animate from.
    const revealFrame = requestAnimationFrame(() => setRevealed(true));
    const startedAt = performance.now();
    function tick(now) {
      const elapsed = now - startedAt;
      const t = Math.min(1, elapsed / SCORE_ANIM_MS);
      setProgress(easeOutCubic(t));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setBarsVisible(true);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(revealFrame);
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return {
    displayedPct: Math.round(targetPct * progress),
    displayedPoints: Math.round(targetPoints * progress),
    ringOffset: revealed ? RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * targetPct) / 100 : RING_CIRCUMFERENCE,
    barsVisible,
  };
}

export default function ReportDashboardClient({
  submission,
  scored,
  pct,
  hotelName,
  name,
  hasAED,
  wonPrizeLabel,
  wonPrizeNote,
  needsDelivery,
  deliverySaved,
  deliveryAddress,
  assessmentDate,
  certificateNumber,
  preparedRows,
  supplementaryRows,
  insightRows,
  criticalCount,
  warnCount,
  goodCount,
  insightSections,
  unitSummaries,
  finalObsText,
}) {
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'critical' | 'warn' | 'good'
  const [activeUnit, setActiveUnit] = useState("all"); // 'all' | 1 | 2 | ... (only offered for a multi-unit property)
  const { barsVisible } = useScoreRingAnimation(pct, scored.total.points);

  // A "Needs Attention"/"Moderate Readiness" verdict is itself a reading of
  // the PREPARED score — showing one here while the score ring next to it
  // says "No AED installed" (no score generated at all) would contradict
  // itself, so this case gets its own honest label instead of falling
  // through the normal score-based tiers.
  // Same score and bands as the public leaderboard (PREPARED %), so a
  // hotel never sees "On track" there and "Needs attention" here.
  const prepPct = scored.prepared.max > 0 ? Math.round((scored.prepared.points / scored.prepared.max) * 100) : pct;
  const statusBadge = !hasAED
    ? { label: "No AED installed", class: "notready", color: "#ef4444", icon: "⚠" }
    : prepPct >= 80
    ? { label: "Response-ready", class: "ready", color: "#10b981", icon: "✓" }
    : prepPct >= 60
    ? { label: "On track", class: "track", color: "#c99a2e", icon: "↗" }
    : { label: "Needs work", class: "warn", color: "#ea7a1a", icon: "!" };
  const { displayedPct: ringPct, ringOffset: prepOffset } = useScoreRingAnimation(prepPct, scored.prepared.points);
  const rank = useLeaderboardRank(hotelName);
  // The address form stays folded until they ask for it: a wall of empty
  // fields above the report reads as homework, not a reward.
  const [claimOpen, setClaimOpen] = useState(!!deliverySaved);
  function openClaim() {
    setClaimOpen(true);
    setTimeout(() => document.getElementById("claim-gift")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
  const fixFirst = [...insightRows.filter((r) => r.status === "critical"), ...insightRows.filter((r) => r.status === "warn")].slice(0, 3);

  // Unit filter runs *before* the urgency filter so the urgency tab counts
  // describe the unit you're actually looking at — "Critical (2)" while
  // AED 3 is selected has to mean two problems on AED 3, not two somewhere
  // on the property. Property-wide rows (training, documentation, contacts)
  // belong to no single machine and are deliberately dropped when one unit
  // is picked: the whole point of that tab is answering "what's wrong with
  // this AED", and they're always there on "All units".
  const unitScopedSections = insightSections
    .map((sec) => ({ ...sec, rows: activeUnit === "all" ? sec.rows : sec.rows.filter((r) => r.unit === activeUnit) }))
    .filter((sec) => sec.rows.length > 0);

  // Switching units resets urgency back to "All" — AED 1 having criticals
  // doesn't mean AED 2 does, and leaving a now-empty "Critical" filter
  // active would show a blank list under a tab that no longer renders.
  function selectUnit(unit) {
    setActiveUnit(unit);
    setActiveTab("all");
  }

  const unitScopedRows = unitScopedSections.flatMap((sec) => sec.rows);
  const tabCounts = {
    all: unitScopedRows.length,
    critical: unitScopedRows.filter((r) => r.status === "critical").length,
    warn: unitScopedRows.filter((r) => r.status === "warn").length,
    good: unitScopedRows.filter((r) => r.status === "good").length,
  };

  const filteredInsightSections = unitScopedSections
    .map((sec) => {
      const rows = sec.rows.filter((r) => {
        if (activeTab === "critical") return r.status === "critical";
        if (activeTab === "warn") return r.status === "warn";
        if (activeTab === "good") return r.status === "good";
        return true;
      });
      return { ...sec, rows };
    })
    .filter((sec) => sec.rows.length > 0);

  return (
    <div className="report-dashboard">
      {/* Top Header Actions */}
      <div className="report-top-nav no-print">
        <Link href="/" className="rp-brand" aria-label="Think Health">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/thinkhealth-logo.png" alt="Think Health" />
        </Link>
        <div className="report-top-actions">
          <PrintButton />
        </div>
      </div>

      {/* Hero Score & Status Banner */}
      <div className="dashboard-hero-card">
        <div className="hero-left">
          {hasAED ? (
            <div className="hero-score-ring">
              <svg viewBox="0 0 120 120" className="score-ring-svg">
                <circle cx="60" cy="60" r="52" className="ring-bg" />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  className="ring-fill"
                  style={{
                    strokeDasharray: RING_CIRCUMFERENCE,
                    strokeDashoffset: prepOffset,
                    stroke: statusBadge.color,
                    transitionDuration: `${SCORE_ANIM_MS}ms`,
                  }}
                />
              </svg>
              <div className="ring-center-content">
                <span className="ring-score-value tabular">{ringPct}%</span>
                <span className="ring-score-max">readiness</span>
              </div>
            </div>
          ) : (
            // No AED installed means there's nothing for a PREPARED score to
            // measure readiness against — showing a ring/number here (even a
            // low one) implied a score was generated when it wasn't, which
            // is exactly what the audit-complete screen now tells the
            // responder *won't* happen for this submission (see
            // AuditCompleteCard.jsx). Same footprint as the ring so the hero
            // layout doesn't jump between the two states.
            <div className="hero-score-ring hero-score-empty">
              <span className="hero-score-empty-icon">⛔</span>
              <span className="hero-score-empty-label">No AED installed</span>
            </div>
          )}
        </div>

        <div className="hero-main-info">
          <div className="hero-header-row">
            <span className={`status-pill ${statusBadge.class}`}>
              <span className="pill-icon">{statusBadge.icon}</span>
              {statusBadge.label}
            </span>
            <span className="hero-date-badge">
              Assessed: {formatReportDate(assessmentDate)}
            </span>
          </div>

          <h1 className="hero-property-title">{hotelName || "Property AED Assessment"}</h1>
          <p className="hero-subtitle">
            Submitted by <b>{name || "Responder"}</b>
            {submission.phone ? <> &middot; <span className="rp-nowrap">{prettyPhone(submission.phone)}</span></> : null}
          </p>
          {hasAED && rank && (
            <Link href={chainOf(hotelName) === "oberoi" ? "/oberoi#leaderboard" : "/#leaderboard"} className="rp-rank no-print">
              <b>Rank #{rank.rank}</b> of {rank.of} hotels on the live leaderboard →
            </Link>
          )}
          <p className="rp-hero-obs">{finalObsText}</p>
        </div>
      </div>

      {!hasAED && (
        <div className="callout notready" style={{ marginTop: 20 }}>
          <b>No AED Unit Installed:</b> This property reported 0 active AED units. Procurement and installation of a working AED unit should be the immediate priority to achieve readiness compliance.
        </div>
      )}

      {fixFirst.length > 0 && (
        <section className="rp-fix">
          <div className="rp-sec-head">
            <h2>Fix these first</h2>
            <span>{criticalCount + warnCount} items flagged · {goodCount} working well</span>
          </div>
          <ol className="rp-fix-list">
            {fixFirst.map((r, i) => (
              <li key={r.id || i} className={`rp-fix-item is-${r.status}`}>
                <span className="rp-fix-num">{i + 1}</span>
                <div className="rp-fix-body">
                  <div className="rp-fix-top">
                    <b>{r.label}{r.unit ? ` · AED ${r.unit}` : ""}</b>
                    <span className={`rp-fix-tag ${r.status}`}>{r.status === "critical" ? "Urgent" : "Soon"}</span>
                  </div>
                  <p>{r.recommendation}</p>
                </div>
              </li>
            ))}
          </ol>
          <a href="#all-findings" className="rp-fix-more no-print">See all {insightRows.length} checks ↓</a>
        </section>
      )}

      <section className="rp-earned">
        <div className="rp-sec-head">
          <h2>What you&rsquo;ve earned</h2>
        </div>
        <div className="rp-earned-grid">
          <div className="rp-earn-card">
            <span className="rp-earn-kicker">Full audit report</span>
            <b>This report</b>
            <p>Every check, every AED, with clear next steps. Save it as a PDF to share with your team.</p>
            <div className="no-print"><PrintButton /></div>
          </div>
          {scored.qualifiesForCertificate ? (
            <a href="#certificate-section" className="rp-earn-card is-cert">
              <span className="rp-earn-kicker">Certificate</span>
              <b>Good Samaritan Warrior</b>
              <p>No. {certificateNumber}</p>
              <span className="rp-earn-link no-print">View &amp; download ↓</span>
            </a>
          ) : (
            <div className="rp-earn-card is-locked">
              <span className="rp-earn-kicker">Certificate</span>
              <b>Locked</b>
              <p>Unlocks once CPR and AED training is recorded as done.</p>
            </div>
          )}
          {wonPrizeLabel && (
            needsDelivery ? (
              <button type="button" onClick={openClaim} className="rp-earn-card is-gift">
                <span className="rp-earn-kicker">Your gift</span>
                <b>{wonPrizeLabel}</b>
                <p>{deliverySaved ? "Address received. We will ship it soon." : "Add a delivery address to receive it."}</p>
                <span className="rp-earn-link no-print">{deliverySaved ? "View address ↓" : "Claim your gift →"}</span>
              </button>
            ) : (
              <div className="rp-earn-card is-gift">
                <span className="rp-earn-kicker">Your gift</span>
                <b>{wonPrizeLabel}</b>
                <p>{wonPrizeNote || "Our AED readiness team will follow up directly."}</p>
              </div>
            )
          )}
        </div>
        {wonPrizeLabel && needsDelivery && claimOpen && (
          <div id="claim-gift" className="rp-claim">
            <DeliveryAddressCard
              submissionId={submission.id}
              wonPrizeLabel={wonPrizeLabel}
              initialSaved={deliverySaved}
              initialAddress={deliveryAddress}
              initialName={name}
            />
          </div>
        )}
      </section>

      {unitSummaries.length > 0 && <AedRegister units={unitSummaries} />}

      {/* Category Performance Visual Breakdown */}
      <section className="dashboard-section">
        <div className="section-header">
          <h2>Score by area</h2>
          <p>How the property scored in each of the 8 PREPARED areas</p>
        </div>

        <div className="category-performance-grid">
          {preparedRows.map((s, i) => {
            const ratio = s.max > 0 ? Math.round((s.points / s.max) * 100) : 0;
            const barBg = ratio >= 75 ? "#10b981" : ratio >= 45 ? "#f59e0b" : "#ef4444";
            return (
              <div className="cat-card" key={s.id}>
                <div className="cat-card-header">
                  <span className="cat-letter-badge">{s.letter || "•"}</span>
                  <span className="cat-title">{s.title}</span>
                  <span className="cat-score-pill tabular" style={{ borderColor: barBg, color: barBg }}>
                    {s.points}/{s.max} pts
                  </span>
                </div>

                <div className="cat-progress-wrap">
                  <div className="cat-progress-bar">
                    <div
                      className="cat-progress-fill"
                      style={{ width: barsVisible ? `${ratio}%` : "0%", background: barBg, transitionDelay: `${i * 70}ms` }}
                    />
                  </div>
                  <span className="cat-pct-label tabular">{ratio}%</span>
                </div>
              </div>
            );
          })}
        </div>

        {supplementaryRows.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <h3 className="subsection-title">Supplementary Sections</h3>
            <div className="category-performance-grid">
              {supplementaryRows.map((s, i) => {
                const ratio = s.max > 0 ? Math.round((s.points / s.max) * 100) : 0;
                const barBg = ratio >= 75 ? "#10b981" : ratio >= 45 ? "#f59e0b" : "#ef4444";
                return (
                  <div className="cat-card" key={s.id}>
                    <div className="cat-card-header">
                      <span className="cat-title">{s.title}</span>
                      <span className="cat-score-pill tabular" style={{ borderColor: barBg, color: barBg }}>
                        {s.points}/{s.max} pts
                      </span>
                    </div>

                    <div className="cat-progress-wrap">
                      <div className="cat-progress-bar">
                        <div
                          className="cat-progress-fill"
                          style={{ width: barsVisible ? `${ratio}%` : "0%", background: barBg, transitionDelay: `${i * 70}ms` }}
                        />
                      </div>
                      <span className="cat-pct-label tabular">{ratio}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Priority Action Items: Urgent / Warning / Compliant Callouts */}
      <section className="dashboard-section" id="all-findings">
        <div className="section-header">
          <h2>All checks</h2>
          <p>
            {unitSummaries.length > 1
              ? "Pick a specific AED to see only that unit's findings, then filter by urgency"
              : "Filtered by urgency so critical fixes come first"}
          </p>
        </div>

        {/* Per-unit tabs — only earn their place on a multi-AED property.
            With one unit every row belongs to it anyway, so a lone "AED 1"
            tab would be a control that can't change anything. */}
        {unitSummaries.length > 1 && (
          <div className="unit-tabs-row no-print">
            <button
              type="button"
              className={`unit-tab unit-tab-all ${activeUnit === "all" ? "active" : ""}`}
              onClick={() => selectUnit("all")}
            >
              <span className="unit-tab-title">All units</span>
              <span className="unit-tab-sub">
                {unitSummaries.length} AEDs · {insightRows.length} checks
              </span>
            </button>
            {unitSummaries.map((u) => {
              const unitCritical = insightRows.filter((r) => r.unit === u.unit && r.status === "critical").length;
              return (
                <button
                  key={u.unit}
                  type="button"
                  className={`unit-tab ${activeUnit === u.unit ? "active" : ""}`}
                  onClick={() => selectUnit(u.unit)}
                >
                  <span className="unit-tab-head">
                    <span className="unit-tab-title">AED {u.unit}</span>
                    {/* A count when this unit has unresolved criticals, a tick
                        when it's clean — so the row answers "which AED is the
                        problem" at a glance. Carried by the badge alone, never
                        by the card's border: with 6 units all flagged, a row of
                        red-bordered cards reads as one undifferentiated alert
                        wall and the colour stops meaning anything. */}
                    {unitCritical > 0 ? (
                      <span className="unit-tab-badge critical">{unitCritical}</span>
                    ) : (
                      <span className="unit-tab-badge ok">✓</span>
                    )}
                  </span>
                  <span className="unit-tab-model">{u.modelLabel || "Model not recorded"}</span>
                  {u.serial && <span className="unit-tab-serial">SN {u.serial}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Filter Tabs */}
        <div className="filter-tabs-row no-print">
          <button
            type="button"
            className={`filter-tab ${activeTab === "all" ? "active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            All Items ({tabCounts.all})
          </button>
          {tabCounts.critical > 0 && (
            <button
              type="button"
              className={`filter-tab critical ${activeTab === "critical" ? "active" : ""}`}
              onClick={() => setActiveTab("critical")}
            >
              🚨 Critical Action Required ({tabCounts.critical})
            </button>
          )}
          {tabCounts.warn > 0 && (
            <button
              type="button"
              className={`filter-tab warn ${activeTab === "warn" ? "active" : ""}`}
              onClick={() => setActiveTab("warn")}
            >
              ⚠️ Warnings / Review ({tabCounts.warn})
            </button>
          )}
          {tabCounts.good > 0 && (
            <button
              type="button"
              className={`filter-tab good ${activeTab === "good" ? "active" : ""}`}
              onClick={() => setActiveTab("good")}
            >
              ✅ Working Well ({tabCounts.good})
            </button>
          )}
        </div>

        {/* Filtered Section Cards */}
        <div className="audit-insights-list">
          {filteredInsightSections.map((sec) => (
            <div className="insight-section-block" key={sec.title}>
              <div className="insight-section-badge">
                <span className="sec-letter">{sec.letter}</span>
                <span className="sec-title">{sec.title}</span>
              </div>

              <div className="insight-rows-stack">
                {sec.rows.map((row) => (
                  <div className={`action-insight-card status-${row.status}`} key={row.id}>
                    <div className="action-card-header">
                      <div className="action-card-title-group">
                        <span className="action-status-icon">
                          {row.status === "critical" ? "🚨" : row.status === "warn" ? "⚠️" : row.status === "good" ? "✅" : "ℹ️"}
                        </span>
                        <h4 className="action-card-label">{row.label}</h4>
                      </div>

                      <span className={`action-status-pill ${row.status}`}>
                        {row.status === "critical"
                          ? "Critical Action Required"
                          : row.status === "warn"
                          ? "Review Recommended"
                          : row.status === "good"
                          ? "Compliant"
                          : "Info"}
                      </span>
                    </div>

                    <div className="action-card-answer">
                      <span className="ans-label">Current Answer:</span> <b>{row.answerText}</b>
                    </div>

                    <div className="action-card-rec">
                      <span className="rec-label">Why It Matters &amp; Action Required:</span>
                      <p>{row.recommendation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Good Samaritan Warrior Certificate Section */}
      {scored.qualifiesForCertificate ? (
        <section id="certificate-section" className="dashboard-section certificate-section">
          <div className="section-header">
            <h2>Your Good Samaritan Warrior Certificate</h2>
            <p>Issued {formatReportDate(assessmentDate)} &middot; Certificate No: {certificateNumber}</p>
          </div>
          {/* Same URL backs the preview and the download — the image is
             generated from the submission itself, so what's on screen is
             exactly what saves. eslint-disable: this is a generated PNG from
             our own API route, not a static asset next/image can optimise. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/certificate/${submission.id}`}
            alt={`Good Samaritan Warrior certificate for ${name || "awardee"}`}
            className="certificate-image"
          />
          <div className="certificate-actions no-print">
            <a className="btn btn-primary" href={`/api/certificate/${submission.id}?download=1`} download>
              Download certificate
            </a>
          </div>
        </section>
      ) : (
        <div className="callout structure" style={{ marginTop: 32 }}>
          <b>Certificate Locked:</b> The Good Samaritan Warrior certificate is awarded once CPR and AED training responses are recorded as completed. Complete that training and resubmit to unlock your official readiness certificate.
        </div>
      )}

      {/* LinkedIn campaign poster, built from this report */}
      <section id="share-poster" className="dashboard-section poster-section no-print">
        <div className="section-header">
          <h2>Share your pledge on LinkedIn</h2>
          <p>Your own campaign poster{hasAED ? ", with your readiness score" : ""}{scored.qualifiesForCertificate ? " and certificate" : ""}. Ready to post.</p>
        </div>
        <PosterShare id={submission.id} hotel={hotelName} score={hasAED ? prepPct : null} />
      </section>

      {/* Property & Respondent Information Table */}
      <section className="dashboard-section" style={{ marginTop: 36 }}>
        <div className="section-header">
          <h2>Property &amp; Assessment Information</h2>
        </div>
        <div className="property-info-card">
          <div className="info-row">
            <span className="info-key">Property Name</span>
            <span className="info-val">{hotelName || "—"}</span>
          </div>
          <div className="info-row">
            <span className="info-key">Contact Name</span>
            <span className="info-val">{name || "—"}</span>
          </div>
          <div className="info-row">
            <span className="info-key">Email Address</span>
            <span className="info-val">{submission.email || "—"}</span>
          </div>
          <div className="info-row">
            <span className="info-key">Phone Number</span>
            <span className="info-val">{submission.phone ? prettyPhone(submission.phone) : "—"}</span>
          </div>
          <div className="info-row">
            <span className="info-key">Assessment Date</span>
            <span className="info-val">{formatReportDate(assessmentDate)}</span>
          </div>
          <div className="info-row">
            <span className="info-key">Total Overall Score</span>
            <span className="info-val tabular">{scored.total.points} / {scored.total.max} ({pct}%)</span>
          </div>
        </div>
      </section>

      {/* Report Conclusion Footer */}
      <div className="report-conclusion">
        <p>
          Your participation in the Think Health AED Readiness Campaign demonstrates your commitment toward emergency preparedness and guest safety. Regular AED inspections, timely maintenance, responder training, and readiness monitoring are essential for effective emergency response.
        </p>
        <p>We strongly recommend periodic reassessment and refresher training to maintain a high level of readiness.</p>
        <p>Thank you for supporting a safer property.</p>
        <p style={{ marginTop: 12 }}>
          Regards,
          <br />
          <b>Think Health Campaign Team</b>
        </p>
      </div>
    </div>
  );
}

function prettyPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return String(p);
}

// Where this hotel sits on the public leaderboard (top 10 only). Hidden
// when it isn't there or the request fails: no rank beats a wrong one.
function useLeaderboardRank(hotelName) {
  const [rank, setRank] = useState(null);
  useEffect(() => {
    const key = String(hotelName || "").trim().toLowerCase();
    if (!key) return;
    let alive = true;
    fetch(`/api/leaderboard?chain=${chainOf(hotelName)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d?.rows) return;
        const row = d.rows.find((x) => String(x.hotel || "").trim().toLowerCase() === key);
        if (row) setRank({ rank: row.rank, of: d.totals?.properties || d.rows.length });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [hotelName]);
  return rank;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ExpiryCell({ value }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return <span className="aed-reg-none">Not given</span>;
  const days = Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - new Date()) / 86400000);
  const tone = days < 0 ? "bad" : days <= 90 ? "warn" : "ok";
  const note = days < 0 ? "Expired" : days <= 90 ? `${days} days left` : "Valid";
  return (
    <span className={`aed-reg-exp tone-${tone}`}>
      <b>{`${+m[3]} ${MON[+m[2] - 1]} ${m[1]}`}</b>
      <small>{note}</small>
    </span>
  );
}

// Every AED the hotel registered, with the serial and both expiry dates
// exactly as entered — the facts the sales team needs, at the top.
function AedRegister({ units }) {
  return (
    <section className="aed-reg">
      <h3>Your AEDs</h3>
      <div className="aed-reg-table" role="table">
        <div className="aed-reg-row aed-reg-head" role="row">
          <span role="columnheader">AED</span>
          <span role="columnheader">Serial number</span>
          <span role="columnheader">Battery expiry</span>
          <span role="columnheader">Pads expiry</span>
        </div>
        {units.map((u) => (
          <div className="aed-reg-row" role="row" key={u.unit}>
            <span role="cell" className="aed-reg-model">
              <i>{u.unit}</i>
              {u.modelLabel || "Model not given"}
            </span>
            <span role="cell" className="aed-reg-serial">{u.serial || <span className="aed-reg-none">Not given</span>}</span>
            <span role="cell" data-label="Battery"><ExpiryCell value={u.batteryExpiry} /></span>
            <span role="cell" data-label="Pads"><ExpiryCell value={u.padsExpiry} /></span>
          </div>
        ))}
      </div>
    </section>
  );
}
