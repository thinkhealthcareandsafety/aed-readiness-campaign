"use client";

import { useEffect, useRef, useState } from "react";
import { CHECKLIST_ITEMS, fieldRoleFor } from "@/lib/inspectionChecklist";
import LiveCamera from "@/components/LiveCamera";
import ReferenceFigure from "@/components/ReferenceFigure";
import { primaryExampleFor, faultExampleFor, preloadReferenceImages } from "@/lib/referenceExamples";
import { scanReadinessClip } from "@/lib/readinessScan";
import { readinessFilmHint } from "@/lib/readinessFilmHints";

// On-screen reminder shown live over the camera preview, before recording
// starts, naming this unit's own indicator — aiming at the large power
// button instead of the small status light was the single biggest cause of
// unusable readiness captures.
function videoGuidanceFor(itemId, model) {
  return itemId === "readiness_indicator" ? readinessFilmHint(model) : undefined;
}

// Fallback sampling for a browser that can't scan every frame (see
// lib/readinessScan.js): evenly spaced frames, scaled to the clip's length.
// These can fall between a blink's frames, so the server judges such a clip
// without a scan — which can only make a pass harder, never easier.
const MIN_VIDEO_FRAMES = 8;
const MAX_VIDEO_FRAMES = 24;
const TARGET_FRAME_INTERVAL_S = 0.4;

// Below this, Gemini's own stated uncertainty means its answer shouldn't
// silently auto-fill a safety-relevant audit field — route it to manual
// review instead (see handleCapture below and the "needs_review" status).
const MIN_CONFIDENCE = 0.55;

// A phone camera photo easily runs 8-12MP (several MB); Gemini only needs
// enough resolution to read a printed label, and every extra megabyte is
// slower to upload on hotel wifi, slower for Gemini to process, and more
// likely to brush up against the request timeout — all three of which get
// worse exactly when many people are auto-scanning at once, not better.
const MAX_IMAGE_EDGE = 1600;

function constrainedSize(width, height, maxEdge) {
  if (width <= maxEdge && height <= maxEdge) return [width, height];
  const scale = maxEdge / Math.max(width, height);
  return [Math.round(width * scale), Math.round(height * scale)];
}

async function downscaleImage(file, maxEdge = MAX_IMAGE_EDGE, quality = 0.85) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Could not read that photo"));
    });
    const [w, h] = constrainedSize(img.naturalWidth, img.naturalHeight, maxEdge);
    if (w === img.naturalWidth && h === img.naturalHeight && file.size < 1.5 * 1024 * 1024) {
      return file; // already small enough — skip the re-encode
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob || file; // fall back to the original rather than block the capture
  } catch {
    return file; // downscaling is an optimization, not a requirement — never let it block a capture
  } finally {
    URL.revokeObjectURL(url);
  }
}

// A cheap client-side gate before a photo ever reaches Gemini — a
// pitch-black, blown-out, or badly out-of-focus capture previously still
// cost a full API round trip (and could brush up against the request
// timeout) before the responder found out it was unusable. Never blocks a
// capture outright (see the "Analyze anyway" escape hatch in
// InspectItemCard below) — this is a fast heads-up, not a hard gate, since
// a heuristic like this can misfire on a legitimately fine photo.
async function assessImageQuality(fileOrBlob) {
  const url = URL.createObjectURL(fileOrBlob);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Could not read that photo"));
    });

    const SIZE = 96;
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    // Cover-fit draw (like object-fit: cover) so a non-square photo's
    // aspect ratio doesn't skew the brightness/blur sample.
    const scale = Math.max(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (SIZE - dw) / 2, (SIZE - dh) / 2, dw, dh);

    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    const gray = new Float32Array(SIZE * SIZE);
    let sum = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const v = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      gray[i] = v;
      sum += v;
    }
    const mean = sum / gray.length;

    // Laplacian edge-energy variance as a blur proxy — a sharp, in-focus
    // photo has strong local contrast (high variance); a blurry one is
    // smooth almost everywhere (low variance).
    let lapSum = 0;
    let lapSumSq = 0;
    let n = 0;
    for (let y = 1; y < SIZE - 1; y++) {
      for (let x = 1; x < SIZE - 1; x++) {
        const idx = y * SIZE + x;
        const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - SIZE] - gray[idx + SIZE];
        lapSum += lap;
        lapSumSq += lap * lap;
        n++;
      }
    }
    const lapMean = lapSum / n;
    const lapVariance = lapSumSq / n - lapMean * lapMean;

    if (mean < 28) return "That photo looks too dark — retake it somewhere brighter.";
    if (mean > 245) return "That photo looks washed out — retake it out of direct glare or reflection.";
    if (lapVariance < 40) return "That photo looks blurry — hold steady and let it focus before capturing.";
    return null;
  } catch {
    return null; // a failed quality check should never block a real capture
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Extracts a duration-scaled number of JPEG frames, evenly spaced across a
// recorded video File/Blob — works the same whether that blob came from
// the OS file picker or from LiveCamera's own MediaRecorder capture, since
// both are just video files at this point.
async function extractFrames(videoFile) {
  const url = URL.createObjectURL(videoFile);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("Could not read video"));
    });
    // A browser's own recording (MediaRecorder WebM) carries no duration in
    // its header: seeking far past the end makes the browser work it out.
    if (!Number.isFinite(video.duration)) {
      await new Promise((resolve) => {
        video.ondurationchange = () => Number.isFinite(video.duration) && resolve();
        video.currentTime = 1e101;
        setTimeout(resolve, 3000);
      });
    }

    const [canvasW, canvasH] = constrainedSize(video.videoWidth, video.videoHeight, MAX_IMAGE_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d");

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const frameCount = Math.min(
      MAX_VIDEO_FRAMES,
      Math.max(MIN_VIDEO_FRAMES, Math.round(duration / TARGET_FRAME_INTERVAL_S))
    );
    const frames = [];
    for (let i = 0; i < frameCount; i++) {
      const t = (duration * (i + 0.5)) / frameCount;
      await new Promise((resolve, reject) => {
        video.onseeked = resolve;
        video.onerror = () => reject(new Error("Could not read video"));
        video.currentTime = t;
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (blob) frames.push(blob);
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// This component only ever mounts after a client-side interaction (see
// autoScanActive in AuditWizard.jsx), never during the server-rendered
// initial HTML — but guarding the `navigator` reference costs nothing and
// avoids a ReferenceError if that ever stops being true.
function hasCamera() {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

async function uploadItem(itemId, aedModel, blobs, { scan, guided } = {}) {
  const form = new FormData();
  form.append("itemId", itemId);
  if (aedModel) form.append("aedModel", aedModel);
  if (scan) form.append("scan", JSON.stringify(scan));
  if (guided) form.append("guided", "1");
  blobs.forEach((blob, i) => form.append("file", blob, `${itemId}_${i}.jpg`));
  const res = await fetch("/api/inspection/analyze", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "AI analysis failed");
  return data;
}

// One task = one concept (CHECKLIST_ITEMS entry) for one physical unit.
// resultKey is also the exact fieldRole the answer gets written back onto
// (see fieldRoleFor in lib/inspectionChecklist.js and
// handleAutoInspectionComplete in components/AuditWizard.jsx) — using the
// same string for both means no separate mapping table to keep in sync.
function buildTasks(unitCount, modelSequence) {
  const tasks = [];
  for (let unit = 1; unit <= Math.max(1, unitCount); unit++) {
    for (const item of CHECKLIST_ITEMS) {
      tasks.push({ unit, model: modelSequence[unit - 1] || null, item, resultKey: fieldRoleFor(item.id, unit) });
    }
  }
  return tasks;
}

// The Inspector's order: the readiness light first (will this AED work right
// now?), then the consumables' dates, then how they're fitted.
const SCAN_ORDER = ["readiness_indicator", "pads_expiry_date", "battery_expiry_date", "battery_attached", "pads_connected"];

// One clear instruction per check, in the Inspector's voice. The example
// photo's own caption then says exactly where that part is on this model.
const INSTRUCTION = {
  readiness_indicator: "Film the small status light for 10 seconds — not the big power button. It can blink as rarely as every 5 seconds, so hold steady.",
  pads_expiry_date: "Photograph the expiry date printed on the pads package.",
  battery_expiry_date: "Photograph the date on the battery label.",
  battery_attached: "Photograph the battery in place, showing it is pushed fully home.",
  pads_connected: "Photograph the pads connector plugged into the AED.",
};

const DONE = ["pass", "fail", "needs_review", "skipped"];

function orderedTasks(unitCount, modelSequence) {
  const rank = (t) => SCAN_ORDER.indexOf(t.item.id);
  return buildTasks(unitCount, modelSequence).sort((a, b) => a.unit - b.unit || rank(a) - rank(b));
}

export default function AutoInspection({ unitCount, modelSequence, modelLabelMap, serialByUnit, onComplete, onCancel }) {
  const [results, setResults] = useState({});
  const tasks = orderedTasks(unitCount || 1, modelSequence || []);
  const [current, setCurrent] = useState(0);
  const topRef = useRef(null);
  // "needs_review" (low AI confidence) and "skipped" both count as done —
  // neither auto-fills its question (handleAutoInspectionComplete in
  // AuditWizard.jsx only acts on pass/fail), so those get answered by hand.
  const doneCount = tasks.filter((t) => DONE.includes(results[t.resultKey]?.status)).length;
  const allDone = doneCount === tasks.length;
  const showSummary = allDone && current >= tasks.length;
  const task = tasks[Math.min(current, tasks.length - 1)];

  useEffect(() => {
    preloadReferenceImages([...new Set(modelSequence || [])]);
  }, [modelSequence]);

  function setStatus(resultKey, patch) {
    setResults((r) => ({ ...r, [resultKey]: { ...r[resultKey], ...patch } }));
  }

  function goTo(i) {
    setCurrent(i);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function goNext() {
    const after = tasks.findIndex((t, i) => i > current && !DONE.includes(results[t.resultKey]?.status));
    const before = tasks.findIndex((t) => !DONE.includes(results[t.resultKey]?.status));
    const next = after !== -1 ? after : before !== -1 ? before : tasks.length;
    goTo(next);
  }

  // `guided`: the clip was filmed in the live camera with its centre circle
  // (see LiveCamera.jsx), so the indicator should be near the middle.
  async function handleCapture(t, file, { guided = false } = {}) {
    const isVideo = t.item.mediaType === "video";
    const preview = isVideo ? null : URL.createObjectURL(file);
    setStatus(t.resultKey, { status: "analyzing", phase: isVideo ? "scanning" : "uploading", preview, startedAt: Date.now() });
    try {
      let blobs;
      let scan = null;
      if (isVideo) {
        // Every frame is scanned for the indicator's blinks first; only if
        // this browser can't, evenly spaced frames go unscanned.
        const scanned = await scanReadinessClip(file);
        if (scanned) {
          const { frames, scanned: _count, ...summary } = scanned;
          blobs = frames;
          scan = summary;
        } else {
          blobs = await extractFrames(file);
        }
      } else {
        blobs = [await downscaleImage(file)];
      }
      setStatus(t.resultKey, { phase: "analyzing" });
      if (!blobs.length) throw new Error("Could not read that clip — please try again.");
      const data = await uploadItem(t.item.id, t.model, blobs, { scan, guided: isVideo && guided });
      // data.status is the readiness verdict (ready/fault/unclear), separate
      // from this check's own pending/analyzing/pass/fail status.
      const { status: readinessStatus, ...rest } = data;
      // A low-confidence read goes to manual review whatever it claims — the
      // AI's own uncertainty shouldn't silently fill a safety-relevant field.
      // An "unclear" readiness clip is a retake; its notes say what to film.
      const unclear = readinessStatus === "unclear";
      const lowConfidence = !unclear && typeof data.confidence === "number" && data.confidence < MIN_CONFIDENCE;
      const status = unclear || lowConfidence ? "needs_review" : data.passed ? "pass" : "fail";
      const notes = lowConfidence
        ? `The AI wasn't sure about this one — please check it yourself. (It read: "${data.notes || "no detail given"}")`
        : data.notes;
      setStatus(t.resultKey, { ...rest, notes, readinessStatus, status });
    } catch (err) {
      setStatus(t.resultKey, { status: "error", notes: err instanceof Error ? err.message : "Analysis failed" });
    }
  }

  // Escape hatch for one stubborn check: recorded with no result, so its
  // question is left for the responder to answer by hand.
  function handleSkip(t) {
    setStatus(t.resultKey, { status: "skipped", notes: undefined, mediaUrl: undefined, confidence: undefined });
  }

  const unitLabel = (t) => {
    const model = modelLabelMap?.[t.model];
    return `AED ${t.unit}${model ? ` · ${model}` : ""}`;
  };
  const multiUnit = (unitCount || 1) > 1;

  return (
    <div className="scan" ref={topRef}>
      <div className="scan-head">
        <div className="scan-head-row">
          <div className="scan-head-title">
            <span className="scan-head-kicker">AI inspection</span>
            <span className="scan-head-unit">{showSummary ? "All checks done" : unitLabel(task)}</span>
            {!showSummary && serialByUnit?.[task.unit - 1] && <span className="scan-head-sn">SN {serialByUnit[task.unit - 1]}</span>}
          </div>
          <span className="scan-head-count">
            <b>{doneCount}</b>/{tasks.length}
          </span>
        </div>
        <div className="scan-segs" aria-hidden="true">
          {tasks.map((t, i) => {
            const st = results[t.resultKey]?.status || "pending";
            return <span key={t.resultKey} className={`scan-seg is-${st}${i === current ? " is-current" : ""}`} />;
          })}
        </div>
      </div>

      {showSummary ? (
        <ScanSummary tasks={tasks} results={results} unitLabel={unitLabel} onUse={() => onComplete(results)} onOpen={goTo} />
      ) : (
        <ActiveCheck
          key={task.resultKey}
          task={task}
          index={current}
          total={tasks.length}
          unitTag={multiUnit ? `AED ${task.unit}` : null}
          result={results[task.resultKey]}
          onCapture={handleCapture}
          onSkip={handleSkip}
          onNext={goNext}
          isLastOpen={tasks.filter((t) => !DONE.includes(results[t.resultKey]?.status)).length <= 1}
        />
      )}

      <div className="scan-list-head">Checklist</div>
      <ol className="scan-list">
        {tasks.map((t, i) => {
          const st = results[t.resultKey]?.status || "pending";
          return (
            <li key={t.resultKey}>
              <button type="button" className={`scan-list-item is-${st}${i === current && !showSummary ? " is-current" : ""}`} onClick={() => goTo(i)}>
                <span className="scan-list-dot">{st === "pass" ? "✓" : st === "fail" || st === "error" ? "!" : st === "needs_review" ? "?" : st === "skipped" ? "–" : i + 1}</span>
                <span className="scan-list-text">
                  <span className="scan-list-title">{t.item.title}</span>
                  {multiUnit && <span className="scan-list-unit">{unitLabel(t)}</span>}
                </span>
                <span className="scan-list-state">{STATE_WORD[st]}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="scan-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Answer manually instead
        </button>
        {allDone && !showSummary && (
          <button type="button" className="btn btn-primary" onClick={() => goTo(tasks.length)}>
            Review results
          </button>
        )}
      </div>
    </div>
  );
}

const STATE_WORD = {
  pending: "",
  analyzing: "Checking…",
  pass: "Passed",
  fail: "Needs attention",
  error: "Try again",
  needs_review: "Check by hand",
  skipped: "Skipped",
};

const TIPS = {
  image: [
    ["frame", "Fill the frame"],
    ["glare", "Avoid glare"],
    ["steady", "Hold steady"],
  ],
  video: [
    ["timer", "10 seconds"],
    ["frame", "Light in the circle"],
    ["steady", "Hold steady"],
  ],
};

function ActiveCheck({ task, index, total, unitTag, result, onCapture, onSkip, onNext, isLastOpen }) {
  const { item } = task;
  const inputRef = useRef(null);
  const [showCamera, setShowCamera] = useState(false);
  // { message, blob } — a capture that failed the quick quality check, held
  // so the responder can retake it or send it anyway.
  const [qualityWarning, setQualityWarning] = useState(null);
  const status = result?.status || "pending";
  const isVideo = item.mediaType === "video";
  const example = primaryExampleFor(item.id, task.model);
  const fault = faultExampleFor(item.id, task.model);
  const hasResult = ["pass", "fail", "needs_review", "error", "skipped"].includes(status);

  async function processCapture(blob, captureInfo) {
    if (!isVideo) {
      const warning = await assessImageQuality(blob);
      if (warning) {
        setQualityWarning({ message: warning, blob });
        return;
      }
    }
    onCapture(task, blob, captureInfo);
  }

  function openCamera() {
    // No getUserMedia (insecure context, old webview): straight to the
    // system picker rather than a camera panel that can only show an error.
    if (hasCamera()) setShowCamera(true);
    else inputRef.current?.click();
  }

  return (
    <section className={`scan-card is-${status}`} aria-live="polite">
      <div className="scan-card-top">
        <span className="scan-card-icon">
          <CheckIcon id={item.id} />
        </span>
        <span className="scan-card-step">
          Check {index + 1} of {total}
        </span>
        {unitTag && <span className="scan-card-unit">{unitTag}</span>}
      </div>
      <h3 className="scan-card-title">{item.title}</h3>
      <p className="scan-card-text">{INSTRUCTION[item.id] || item.description}</p>

      <input
        ref={inputRef}
        type="file"
        accept={isVideo ? "video/*" : "image/*"}
        capture="environment"
        className="inspect-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) processCapture(file);
        }}
      />

      {showCamera ? (
        <div className="scan-camera">
          <LiveCamera
            mediaType={item.mediaType}
            guidance={videoGuidanceFor(item.id, task.model)}
            onCapture={(blob, info) => {
              setShowCamera(false);
              processCapture(blob, info);
            }}
            onCancel={() => setShowCamera(false)}
          />
        </div>
      ) : qualityWarning ? (
        <div className="scan-verdict is-needs_review">
          <VerdictHead tone="needs_review" title="Let's retake that" />
          <p className="scan-verdict-notes">{qualityWarning.message}</p>
          <div className="scan-cta-col">
            <button
              type="button"
              className="btn btn-primary scan-cta"
              onClick={() => {
                setQualityWarning(null);
                openCamera();
              }}
            >
              Retake the photo
            </button>
            <button
              type="button"
              className="scan-link"
              onClick={() => {
                const blob = qualityWarning.blob;
                setQualityWarning(null);
                onCapture(task, blob);
              }}
            >
              Use it anyway
            </button>
          </div>
        </div>
      ) : status === "analyzing" ? (
        <AnalysisProgress result={result} isVideo={isVideo} />
      ) : hasResult ? (
        <div className={`scan-verdict is-${status}`}>
          <VerdictHead tone={status} title={VERDICT_TITLE[status](item.title)} />
          {(result?.mediaUrl || result?.preview) && (
            <div className="scan-verdict-shot">
              {/* eslint-disable-next-line @next/next/no-img-element -- the responder's own capture */}
              <img src={result.mediaUrl || result.preview} alt="Your photo" />
            </div>
          )}
          {result?.expiry_date && <p className="scan-verdict-read">Date read: <b>{result.expiry_date}</b></p>}
          {result?.notes && <p className="scan-verdict-notes">{result.notes}</p>}
          {status === "skipped" && <p className="scan-verdict-notes">You&apos;ll answer this one yourself in the form.</p>}
          <div className="scan-cta-col">
            <button type="button" className="btn btn-primary scan-cta" onClick={onNext}>
              {isLastOpen && status !== "error" ? "See results" : "Next check"}
              <ArrowIcon />
            </button>
            <div className="scan-link-row">
              <button type="button" className="scan-link" onClick={openCamera}>
                {isVideo ? "Film again" : "Retake"}
              </button>
              {(status === "fail" || status === "error" || status === "needs_review") && (
                <button type="button" className="scan-link" onClick={() => onSkip(task)}>
                  Skip — I&apos;ll answer it myself
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {example ? (
            <div className="scan-example">
              <ReferenceFigure example={example} zoomable caption priority />
              {fault && fault !== example && (
                <details className="scan-fault">
                  <summary>What a problem looks like</summary>
                  <ReferenceFigure example={fault} zoomable caption />
                </details>
              )}
            </div>
          ) : (
            <p className="scan-noexample">We don&apos;t have an example photo for this model yet — just follow the instruction above.</p>
          )}
          <ul className="scan-tips">
            {TIPS[isVideo ? "video" : "image"].map(([icon, text]) => (
              <li key={text}>
                <TipIcon id={icon} />
                {text}
              </li>
            ))}
          </ul>
          <div className="scan-cta-col">
            <button type="button" className="btn btn-primary scan-cta" onClick={openCamera}>
              {isVideo ? <VideoIcon /> : <CameraIcon />}
              {isVideo ? "Film the light" : "Take the photo"}
            </button>
            <div className="scan-link-row">
              <button type="button" className="scan-link" onClick={() => inputRef.current?.click()}>
                {isVideo ? "Upload a video instead" : "Upload a photo instead"}
              </button>
              <button type="button" className="scan-link" onClick={() => onSkip(task)}>
                Skip this check
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const VERDICT_TITLE = {
  pass: () => "Looks good",
  fail: () => "Needs attention",
  needs_review: () => "Please check this one yourself",
  error: () => "We couldn't read that",
  skipped: () => "Skipped",
};

function VerdictHead({ tone, title }) {
  return (
    <div className="scan-verdict-head">
      <span className={`scan-verdict-badge is-${tone}`} aria-hidden="true">
        {tone === "pass" ? "✓" : tone === "fail" || tone === "error" ? "!" : tone === "skipped" ? "–" : "?"}
      </span>
      <span className="scan-verdict-title">{title}</span>
    </div>
  );
}

// The Inspector's analysis screen: what's happening, step by step, so a
// 5-15 s wait reads as work being done rather than a frozen page.
function AnalysisProgress({ result, isVideo }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(t);
  }, []);
  const elapsed = (now - (result?.startedAt || now)) / 1000;
  const steps = isVideo
    ? ["Scanning every frame for the light", "Sending the clearest frames", "Checking the light against this model"]
    : ["Uploading your photo", "Reading the label", "Checking it against this model"];
  const phaseIndex = result?.phase === "analyzing" ? (elapsed > 4 ? 2 : 1) : 0;
  return (
    <div className="scan-analyzing">
      {result?.preview && (
        <div className="scan-analyzing-shot">
          {/* eslint-disable-next-line @next/next/no-img-element -- the responder's own capture */}
          <img src={result.preview} alt="" />
          <span className="scan-analyzing-sweep" aria-hidden="true" />
        </div>
      )}
      <ol className="scan-analyzing-steps">
        {steps.map((s, i) => (
          <li key={s} className={i < phaseIndex ? "is-done" : i === phaseIndex ? "is-active" : ""}>
            <span className="scan-analyzing-dot" aria-hidden="true" />
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ScanSummary({ tasks, results, unitLabel, onUse, onOpen }) {
  const count = (s) => tasks.filter((t) => results[t.resultKey]?.status === s).length;
  const passed = count("pass");
  const flagged = count("fail");
  const manual = count("needs_review") + count("skipped") + count("error");
  return (
    <section className="scan-card scan-summary">
      <div className="scan-summary-ring" aria-hidden="true">
        <span>{passed}</span>
        <small>of {tasks.length}</small>
      </div>
      <h3 className="scan-card-title">Inspection complete</h3>
      <p className="scan-card-text">
        {passed} passed{flagged ? `, ${flagged} need${flagged === 1 ? "s" : ""} attention` : ""}
        {manual ? `, ${manual} to answer yourself` : ""}. We&apos;ll fill these into your audit — you can still change any answer.
      </p>
      {flagged > 0 && (
        <ul className="scan-summary-flags">
          {tasks
            .map((t, i) => ({ t, i }))
            .filter(({ t }) => results[t.resultKey]?.status === "fail")
            .map(({ t, i }) => (
              <li key={t.resultKey}>
                <button type="button" onClick={() => onOpen(i)}>
                  <b>{t.item.title}</b> · {unitLabel(t)}
                </button>
              </li>
            ))}
        </ul>
      )}
      <button type="button" className="btn btn-primary scan-cta" onClick={onUse}>
        Use these results
        <ArrowIcon />
      </button>
    </section>
  );
}

function CheckIcon({ id }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" };
  if (id === "readiness_indicator")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <circle cx="12" cy="12" r="3" />
        <path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7" />
      </svg>
    );
  if (id === "battery_expiry_date" || id === "battery_attached")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <rect x="3" y="7" width="16" height="10" rx="2" />
        <path d="M21 10.5v3M7 10v4M10.5 10v4" />
      </svg>
    );
  if (id === "pads_connected")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v5" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" {...p}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 9h16M9 3v4M15 3v4M8 13h3" />
    </svg>
  );
}

function TipIcon({ id }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (id === "glare")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  if (id === "steady")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8a8 8 0 0 0 16 0v-2a2 2 0 0 0-4 0" />
      </svg>
    );
  if (id === "timer")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2.5M9 2h6" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" {...p}>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="m16 10 5-3v10l-5-3" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
