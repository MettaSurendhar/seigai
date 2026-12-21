import { useState } from "react";

const KEY = "signstage.privacyNoteSeen";

/** Shown to the presenter until dismissed once on this device. */
export function PrivacyNote() {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== "1");
  if (!open) return null;
  return (
    <aside aria-label="Privacy" className="mb-6 flex flex-wrap items-start justify-between gap-3 rounded-xl border-2 border-blue-800 p-4 dark:border-blue-300">
      <p>
        <strong>Privacy:</strong> your camera video goes only to Sign-Speak to read your signing. SignStage does not store
        video. Rehearsal recordings stay in this browser.
      </p>
      <button type="button" className="btn" onClick={() => {
        localStorage.setItem(KEY, "1");
        setOpen(false);
      }}>
        Got it
      </button>
    </aside>
  );
}
