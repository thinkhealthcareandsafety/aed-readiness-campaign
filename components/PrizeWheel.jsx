"use client";

import { useEffect, useMemo, useState } from "react";
import { PRIZES, WHEEL_SLICES, SMARTX_PER_AED_PER_DAY, VOUCHER_VALUE, smartxYearValue, formatInr } from "@/lib/prizes";

const SLICES = WHEEL_SLICES.map((id) => PRIZES.find((p) => p.id === id));
const N = SLICES.length;
const SLICE_DEG = 360 / N;
const SPIN_MS = 5600;
const SPIN_TURNS = 7;
const C = 170; // viewBox centre (340 x 340)
const R = 150; // slice radius (inside the bezel)
const PHOTO_R = 88; // distance of each photo disc from the centre
const LABEL_R = 124; // baseline radius of the curved slice label

// Quiet ivory wedges split by gold hairlines: the photos and the engraved
// labels identify each gift, so the wedges stay out of the way.
const WEDGE = ["#ffffff", "#f7f1e5", "#ffffff", "#f7f1e5", "#fbf7ee"];
const GOLD = "#c9a25a";

function polar(deg, r) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(rad), C + r * Math.sin(rad)];
}

function slicePath(i) {
  const a0 = i * SLICE_DEG;
  const [x0, y0] = polar(a0, R);
  const [x1, y1] = polar(a0 + SLICE_DEG, R);
  return `M${C},${C} L${x0.toFixed(2)},${y0.toFixed(2)} A${R},${R} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`;
}

// Clockwise arc across the slice, so the label reads left-to-right when the
// slice sits under the pointer.
function labelArc(i) {
  const a0 = i * SLICE_DEG + 4;
  const [x0, y0] = polar(a0, LABEL_R);
  const [x1, y1] = polar(a0 + SLICE_DEG - 8, LABEL_R);
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${LABEL_R},${LABEL_R} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

function Confetti() {
  const bits = useMemo(() => {
    const colors = ["#c9a25a", "#e9cf94", "#2f5d5a", "#6aa8a0", "#d9761c", "#e8dcc4"];
    // Deterministic spread (no Math.random in render).
    return Array.from({ length: 64 }, (_, i) => ({
      left: (i * 61.8) % 100,
      delay: (i % 12) * 0.05,
      dur: 2 + ((i * 7) % 12) / 10,
      rot: (i * 137) % 360,
      drift: ((i * 29) % 120) - 60,
      color: colors[i % colors.length],
      w: 7 + (i % 3) * 3,
    }));
  }, []);
  return (
    <div className="pw-confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          style={{
            left: `${b.left}%`,
            background: b.color,
            width: b.w,
            height: b.w * 0.42,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
            "--rot": `${b.rot}deg`,
            "--drift": `${b.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function Wheel({ angle = 0, spinning = false, reducedMotion = false }) {
  return (
    <svg
      viewBox="0 0 340 340"
      className={`pw-wheel${spinning ? " is-spinning" : ""}`}
      style={{ transform: `rotate(${angle}deg)`, transitionDuration: reducedMotion ? "0ms" : `${SPIN_MS}ms` }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pwBezel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f5d5a" />
          <stop offset="1" stopColor="#173533" />
        </linearGradient>
        <radialGradient id="pwWedgeShade" cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#7a5a1c" stopOpacity=".07" />
        </radialGradient>
        {SLICES.map((p, i) => (
          <path key={i} id={`pw-arc-${i}`} d={labelArc(i)} />
        ))}
        <clipPath id="pwPhotoClip">
          <circle cx={C} cy={C - PHOTO_R} r="33" />
        </clipPath>
      </defs>

      {/* Bezel */}
      <circle cx={C} cy={C} r="168" fill="url(#pwBezel)" />
      <circle cx={C} cy={C} r="166.5" fill="none" stroke={GOLD} strokeOpacity=".55" strokeWidth="1" />

      {/* Wedges */}
      {SLICES.map((p, i) => (
        <path key={i} d={slicePath(i)} fill={WEDGE[i % WEDGE.length]} />
      ))}
      <circle cx={C} cy={C} r={R} fill="url(#pwWedgeShade)" />
      {SLICES.map((p, i) => {
        const [x, y] = polar(i * SLICE_DEG, R);
        return <line key={`d${i}`} x1={C} y1={C} x2={x} y2={y} stroke={GOLD} strokeWidth="1.4" strokeOpacity=".85" />;
      })}
      <circle cx={C} cy={C} r={R} fill="none" stroke={GOLD} strokeWidth="2.5" />

      {/* Photo discs + engraved labels */}
      {SLICES.map((p, i) => (
        <g key={`m${i}`} transform={`rotate(${i * SLICE_DEG + SLICE_DEG / 2} ${C} ${C})`}>
          <circle cx={C} cy={C - PHOTO_R + 1.5} r="37" fill="#5a4a2a" opacity=".08" />
          <circle cx={C} cy={C - PHOTO_R} r="36" fill="#fff" stroke="#eadfc8" strokeWidth="1" />
          <image
            href={p.image}
            x={C - 41}
            y={C - PHOTO_R - 41}
            width="82"
            height="82"
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#pwPhotoClip)"
          />
        </g>
      ))}
      {SLICES.map((p, i) => (
        <text key={`t${i}`} className="pw-wheel-label">
          <textPath href={`#pw-arc-${i}`} startOffset="50%" textAnchor="middle">
            {(p.short || p.label).toUpperCase()}
          </textPath>
        </text>
      ))}

      {/* Marquee lights on the bezel */}
      {Array.from({ length: N * 4 }, (_, i) => {
        const [x, y] = polar(i * (SLICE_DEG / 4) + SLICE_DEG / 8, 159);
        return (
          <g key={i} className={i % 2 ? "pw-bulb pw-bulb-b" : "pw-bulb pw-bulb-a"}>
            <circle cx={x} cy={y} r="4.6" fill="#f6dfa8" opacity=".22" />
            <circle cx={x} cy={y} r="2.5" fill="#fbecc6" />
          </g>
        );
      })}
    </svg>
  );
}

function PrizeValue({ prize, aedCount }) {
  const n = Math.max(1, aedCount || 1);
  if (prize === "aedsmartx") {
    return (
      <div className="pw-value">
        <p className="pw-value-k">Worth</p>
        <p className="pw-value-v">{formatInr(smartxYearValue(n))}</p>
        <p className="pw-value-math">
          {`${formatInr(SMARTX_PER_AED_PER_DAY)} per AED per day × ${n} AED${n > 1 ? "s" : ""} × 365 days — yours free`}
        </p>
        <ul className="pw-value-list">
          <li>Pad and battery expiry alerts before anything lapses</li>
          <li>Guided monthly inspections on any phone</li>
          <li>One readiness dashboard for every AED you own</li>
        </ul>
      </div>
    );
  }
  if (prize === "buyaed_voucher") {
    return (
      <div className="pw-value">
        <p className="pw-value-k">Worth</p>
        <p className="pw-value-v">{formatInr(VOUCHER_VALUE)}</p>
        <p className="pw-value-math">Off your next BuyAEDIndia order: pads, batteries, AEDs or accessories</p>
      </div>
    );
  }
  return null;
}

// The prize was decided server-side at submission (app/api/submissions/
// route.js). This only lands the wheel on that pre-decided slice.
export default function PrizeWheel({ prize, onDone, aedCount = 1 }) {
  const [angle, setAngle] = useState(0);
  const [started, setStarted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Land on a middle slice of the winning gift, not always the first one.
  const winIndex = prize === "buyaed_voucher" ? 3 : 2;
  const win = PRIZES.find((p) => p.id === prize) || SLICES[winIndex];

  useEffect(() => {
    // prefers-reduced-motion is only readable on the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client-only read
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    // Land the winning slice's centre under the 12 o'clock pointer, a little
    // off dead-centre (never past a divider) so it feels like a real wheel.
    // Written to survive Strict Mode's double-run: each run owns its timer.
    const jitter = reducedMotion ? 0 : (((winIndex * 37) % 10) / 10 - 0.5) * SLICE_DEG * 0.5;
    const landing = 360 - (winIndex * SLICE_DEG + SLICE_DEG / 2);
    const target = reducedMotion ? landing : SPIN_TURNS * 360 + landing + jitter;
    if (reducedMotion) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- responds to the visitor's own Spin tap
      setAngle(target);
      setRevealed(true);
      return;
    }
    const raf = requestAnimationFrame(() => setAngle(target));
    const t = setTimeout(() => setRevealed(true), SPIN_MS + 450);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- winIndex comes from a prop that never changes here
  }, [started, reducedMotion]);

  const spinning = started && !revealed;

  return (
    <div className="pw-overlay" role="dialog" aria-modal="true" aria-label="Spin for your thank-you gift">
      <div className={`pw-card${revealed ? " is-revealed" : ""}${spinning ? " is-spinning" : ""}`}>
        {revealed && !reducedMotion && <Confetti />}

        {revealed ? (
          <div className="pw-win" key="win">
            <p className="pw-kicker">Congratulations</p>
            <h2 className="pw-title">You&rsquo;ve won</h2>
            <div className="pw-win-stage">
              <span className="pw-rays" aria-hidden="true" />
              <div className="pw-win-photo">
                {/* eslint-disable-next-line @next/next/no-img-element -- static prize photo */}
                <img src={win.image} alt="" />
              </div>
            </div>
            <p className="pw-win-name">{win.label}</p>
            <PrizeValue prize={prize} aedCount={aedCount} />
            <p className="pw-win-note">
              {prize === "aedsmartx"
                ? "Our team will call to set it up for your property."
                : prize === "buyaed_voucher"
                  ? "Our team will send your voucher code."
                  : "Our team will call to arrange delivery."}
            </p>
            <button type="button" className="pw-cta" onClick={() => onDone?.()}>
              See your readiness report
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
            <p className="pw-foot">Saved with your audit &mdash; nothing to note down.</p>
          </div>
        ) : (
          <>
            <div className="pw-top">
              <p className="pw-received">
                <span className="pw-received-tick">
                  <CheckIcon />
                </span>
                Audit received
              </p>
              <h2 className="pw-title">A thank-you gift for your team</h2>
              <p className="pw-sub">Every audit wins: a free year of AEDSmartX or ₹500 off at BuyAEDIndia.</p>
            </div>

            <div className="pw-stage">
              <span className="pw-stage-shadow" aria-hidden="true" />
              <Wheel angle={angle} spinning={spinning} reducedMotion={reducedMotion} />
              <span className="pw-gloss" aria-hidden="true" />
              <div className={`pw-pointer${spinning ? " is-ticking" : ""}`} aria-hidden="true">
                <svg viewBox="0 0 36 44">
                  <defs>
                    <linearGradient id="pwGold" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#f3dca4" />
                      <stop offset=".55" stopColor="#c9a25a" />
                      <stop offset="1" stopColor="#9c7631" />
                    </linearGradient>
                  </defs>
                  <path d="M18 42 5.5 15.5A13.5 13.5 0 1 1 30.5 15.5Z" fill="url(#pwGold)" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
                  <circle cx="18" cy="13.5" r="4.2" fill="#1e3f3d" />
                </svg>
              </div>
              <button type="button" className="pw-hub" onClick={() => setStarted(true)} disabled={started} aria-label="Spin the wheel">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20.5s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.5 2.7c0 5.7-7.5 10.1-7.5 10.1Z" />
                  <path d="M6.2 12.4h3.1l1.4-2.6 2.2 4.6 1.4-2h3.5" />
                </svg>
              </button>
            </div>

            <ul className="sr-only" aria-label="Gifts on the wheel">
              {PRIZES.map((p) => (
                <li key={p.id}>{p.label}</li>
              ))}
            </ul>

            <button type="button" className="pw-cta" disabled={spinning} onClick={() => setStarted(true)}>
              {spinning ? "Spinning…" : "Spin the wheel"}
            </button>
            <p className="pw-foot" aria-live="polite">
              {spinning ? "Good luck." : "One spin per audit."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// Non-interactive copy for the landing page.
export function StaticWheel() {
  return (
    <div className="pw-stage pw-stage-static">
      <span className="pw-stage-shadow" aria-hidden="true" />
      <Wheel />
      <span className="pw-gloss" aria-hidden="true" />
      <div className="pw-pointer" aria-hidden="true">
        <svg viewBox="0 0 36 44">
          <path d="M18 42 5.5 15.5A13.5 13.5 0 1 1 30.5 15.5Z" fill="#c9a25a" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="18" cy="13.5" r="4.2" fill="#1e3f3d" />
        </svg>
      </div>
      <span className="pw-hub" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20.5s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.5 2.7c0 5.7-7.5 10.1-7.5 10.1Z" />
          <path d="M6.2 12.4h3.1l1.4-2.6 2.2 4.6 1.4-2h3.5" />
        </svg>
      </span>
    </div>
  );
}
