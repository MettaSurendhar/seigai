import { useState } from "react";
import { Icon } from "./ui/Icon";

const KEY = "signstage.privacyNoteSeen.v2";

/** Shown to the presenter until dismissed once on this device. */
export function PrivacyNote() {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== "1");
  if (!open) return null;
  return (
    <aside aria-label="Privacy" className="card mb-6 flex flex-wrap items-start gap-3 p-4">
      <Icon name="info" className="mt-0.5 text-plum-9" />
      <p className="min-w-0 flex-1">
        No sign-in needed: your talks are kept for this browser. Your camera video goes only to Sign-Speak to read your
        signing and is never stored. SignStage counts which features are used, anonymously, with no names or IP addresses.
      </p>
      <button type="button" className="btn btn-sm" onClick={() => { localStorage.setItem(KEY, "1"); setOpen(false); }}>Got it</button>
    </aside>
  );
}
