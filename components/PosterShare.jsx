"use client";

import { useEffect, useRef, useState } from "react";

// Preview + actions for one report's LinkedIn campaign poster. The image is
// rendered on the server from the report's own data (app/api/poster/[id]), so
// what's previewed here is exactly what downloads and what LinkedIn shows.

export function posterCaption({ hotel, score }) {
  const where = hotel || "Our property";
  const scored = score != null ? ` with an AED readiness score of ${score}/100` : "";
  return `I pledged for a safer world. ${where} completed the AED Readiness audit by Think Health${scored}. In a cardiac emergency every second matters, and we're ready.\n\n#AEDReady #SaveLives #ThinkHealth #AEDSmartX`;
}

export default function PosterShare({ id, hotel, score, admin = false }) {
  const [v, setV] = useState(0); // bumped by "Regenerate" to skip any cached copy
  const [state, setState] = useState("loading"); // loading | ready | error
  const [copied, setCopied] = useState(false);
  const img = useRef(null);
  const q = v ? `&v=${v}` : "";

  // A cached poster can finish loading before React attaches onLoad (it's in
  // the server HTML), which would leave it hidden behind the loading state.
  useEffect(() => {
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth ? "ready" : "error");
  }, [v]);

  function regenerate() {
    setState("loading");
    setV(Date.now());
  }

  function shareOnLinkedIn() {
    const url = `${window.location.origin}/share/${id}`;
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(posterCaption({ hotel, score }));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // clipboard blocked: nothing useful to show
    }
  }

  return (
    <div className="ps">
      <div className={`ps-frame is-${state}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={v}
          ref={img}
          src={`/api/poster/${id}?preview=1${q}`}
          alt={`AED Readiness Campaign poster for ${hotel || "this property"}`}
          width={1200}
          height={675}
          onLoad={() => setState("ready")}
          onError={() => setState("error")}
        />
        {state === "loading" && <span className="ps-status">Creating poster…</span>}
        {state === "error" && (
          <span className="ps-status">
            Couldn&apos;t create the poster.{" "}
            <button type="button" className="ps-link" onClick={regenerate}>Try again</button>
          </span>
        )}
      </div>
      <div className="ps-actions">
        <button type="button" className="ps-btn ps-linkedin" onClick={shareOnLinkedIn}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.07 2.07 0 1 1 0-4.13 2.07 2.07 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/></svg>
          Share on LinkedIn
        </button>
        <a className="ps-btn" href={`/api/poster/${id}?download=1${q}`} download>
          Download HD image
        </a>
        <button type="button" className="ps-btn" onClick={copyCaption}>
          {copied ? "Caption copied ✓" : "Copy caption"}
        </button>
        {admin && (
          <button type="button" className="ps-btn ps-quiet" onClick={regenerate} disabled={state === "loading"}>
            Regenerate
          </button>
        )}
      </div>
      <p className="ps-hint">
        Tip: download the image and add it to a LinkedIn post with the caption. It shows the full poster, not a link preview.
      </p>
    </div>
  );
}
