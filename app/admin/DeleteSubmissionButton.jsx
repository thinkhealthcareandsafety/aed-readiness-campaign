"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Deleting a real hotel's audit can't be undone, so it takes deliberate
// effort: open the box, then type the word "delete" by hand (paste and
// drag-drop are blocked) before the red button unlocks.
const WORD = "delete";

export default function DeleteSubmissionButton({ id, label }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ready = typed.trim().toLowerCase() === WORD;

  async function handleDelete() {
    if (!ready || busy) return;
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/admin/submissions/${id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setErr("Couldn't delete. Please try again.");
      return;
    }
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className="admin-delete-btn" onClick={() => setOpen(true)} aria-label="Delete submission">
        Delete
      </button>
    );
  }

  const block = (e) => e.preventDefault();
  return (
    <div className="dsh-del" role="group" aria-label="Confirm delete">
      <p>
        Permanently delete the audit{label ? <> from <b>{label}</b></> : null}? Type <b>{WORD}</b> to confirm.
      </p>
      <div className="dsh-del-row">
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onPaste={block}
          onDrop={block}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={WORD}
          aria-label={`Type ${WORD} to confirm`}
          autoFocus
        />
        <button type="button" className="dsh-del-go" onClick={handleDelete} disabled={!ready || busy}>
          {busy ? "Deleting…" : "Delete"}
        </button>
        <button type="button" className="dsh-del-cancel" onClick={() => (setOpen(false), setTyped(""), setErr(""))}>
          Cancel
        </button>
      </div>
      {err && <p className="dsh-del-err">{err}</p>}
    </div>
  );
}
