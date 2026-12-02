"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// One reference photo, marked up the way the AED SmartX Inspector does it:
// the part to look at is spotlit and ringed, and — when it's small — shown
// again magnified in a round loupe. Ported from the Inspector's
// components/inspection/ReferenceFigure.tsx (Tailwind there, plain CSS here:
// see the .rf-* rules in app/globals.css). Photos come from
// lib/referenceExamples.js.

const KIND = {
  good: { label: "Correct", tone: "good" },
  bad: { label: "Wrong", tone: "bad" },
  neutral: { label: "Example", tone: "neutral" },
};

// Only a part small enough to be hard to read gets a magnifier.
function wantsLoupe(f) {
  return f.w <= 0.3 && f.h <= 0.3;
}

// Breathing room around the marked part, so the ring doesn't sit on it.
function padded(f) {
  const px = 0.016;
  const py = 0.022;
  const x = Math.max(0, f.x - px);
  const y = Math.max(0, f.y - py);
  return { x, y, w: Math.min(1 - x, f.w + 2 * px), h: Math.min(1 - y, f.h + 2 * py) };
}

// Whichever free corner is farthest from the part (top-left holds the label).
function farthestCorner(f, taken) {
  const cx = (f.x + f.w / 2) * 4;
  const cy = (f.y + f.h / 2) * 3;
  const points = { br: [4, 3], tr: [4, 0], bl: [0, 3] };
  return Object.keys(points)
    .filter((c) => c !== taken)
    .sort((a, b) => Math.hypot(points[b][0] - cx, points[b][1] - cy) - Math.hypot(points[a][0] - cx, points[a][1] - cy))[0];
}

function closeupZoom(f) {
  return Math.min(3.2, 1 / Math.max(f.w * 1.7, f.h * 1.7));
}

function Loupe({ src, focus, corner, diameter }) {
  const fill = 0.8;
  const width = Math.min((fill * diameter) / Math.max(focus.w, focus.h * 0.75), diameter * 8.5);
  const height = width * 0.75;
  const cx = focus.x + focus.w / 2;
  const cy = focus.y + focus.h / 2;
  return (
    <div aria-hidden="true" className={`rf-loupe rf-corner-${corner}`} style={{ width: diameter, height: diameter }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static reference photo */}
      <img
        src={src}
        alt=""
        draggable={false}
        style={{ width, height, left: diameter / 2 - cx * width, top: diameter / 2 - cy * height }}
      />
    </div>
  );
}

function Closeup({ example }) {
  const f = example.focus;
  const zoom = closeupZoom(f);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const left = clamp(0.5 - (f.x + f.w / 2) * zoom, 1 - zoom, 0);
  const top = clamp(0.5 - (f.y + f.h / 2) * zoom, 1 - zoom, 0);
  return (
    <div className="rf-frame">
      {/* eslint-disable-next-line @next/next/no-img-element -- static reference photo */}
      <img
        className="rf-closeup-img"
        src={example.src}
        alt={`Close-up: ${example.caption}`}
        draggable={false}
        style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, left: `${left * 100}%`, top: `${top * 100}%` }}
      />
      <span className="rf-pill rf-pill-neutral">Close-up</span>
    </div>
  );
}

function FigureDialog({ example, onClose }) {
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
  // Portaled to <body>: a fixed element inside the wizard card's animated
  // (transformed) box would be positioned against the card, not the screen.
  return createPortal(
    <div className="rf-dialog-backdrop" onClick={onClose} role="presentation">
      <div className="rf-dialog" role="dialog" aria-modal="true" aria-label={example.caption} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rf-dialog-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        {example.focus && wantsLoupe(example.focus) ? (
          <>
            <Closeup example={example} />
            <div className="rf-dialog-whole">
              <ReferenceFigure example={example} showLens={false} />
            </div>
          </>
        ) : (
          <ReferenceFigure example={example} size="lg" />
        )}
        <p className="rf-dialog-caption">{example.caption}</p>
      </div>
    </div>,
    document.body
  );
}

/**
 * @param example  an entry from lib/referenceExamples.js
 * @param size     "md" (default) or "lg" — only changes the loupe
 * @param showLens off where a close-up is already on screen
 * @param zoomable tap to open the enlarged view
 * @param caption  render the caption under the photo
 */
export default function ReferenceFigure({ example, size = "md", showLens = true, zoomable = false, caption = false, priority = false }) {
  const [open, setOpen] = useState(false);
  if (!example) return null;
  const { src, kind = "neutral", focus } = example;
  const k = KIND[kind] || KIND.neutral;
  const label = example.illustration ? (kind === "neutral" ? "Illustration" : `${k.label} · illustration`) : k.label;
  const lens = showLens && focus && wantsLoupe(focus) ? focus : null;
  const lensCorner = lens ? farthestCorner(lens) : null;
  const expandCorner = farthestCorner(focus || { x: 0.5, y: 0.5, w: 0, h: 0 }, lensCorner);
  const spot = focus ? padded(focus) : null;

  return (
    <figure className="rf">
      <div className="rf-frame">
        {/* eslint-disable-next-line @next/next/no-img-element -- static reference photo, already sized */}
        <img className="rf-img" src={src} alt={example.caption} loading={priority ? "eager" : "lazy"} decoding="async" draggable={false} />
        {spot && (
          <div
            aria-hidden="true"
            className="rf-spot"
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }}
          >
            <span className="rf-spot-ring" />
            <span className="rf-spot-pulse" />
          </div>
        )}
        {lens && <Loupe src={src} focus={lens} corner={lensCorner} diameter={size === "lg" ? 148 : 96} />}
        <span className={`rf-pill rf-pill-${k.tone}`}>
          {kind === "good" && <TickIcon />}
          {kind === "bad" && <CrossIcon />}
          {label}
        </span>
        {zoomable && (
          <>
            <button type="button" className="rf-open" onClick={() => setOpen(true)} aria-label={`Enlarge: ${example.caption}`} />
            <span aria-hidden="true" className={`rf-expand rf-corner-${expandCorner}`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </span>
          </>
        )}
      </div>
      {caption && <figcaption className="rf-caption">{example.caption}</figcaption>}
      {open && <FigureDialog example={example} onClose={() => setOpen(false)} />}
    </figure>
  );
}

function TickIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
