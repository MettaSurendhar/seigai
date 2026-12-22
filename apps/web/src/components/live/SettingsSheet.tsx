import { useEffect, useRef } from "react";
import type { AudienceMode, HoldMode } from "@signstage/shared";
import { Icon } from "../ui/Icon";
import { ThemeToggle } from "../ui/ThemeToggle";

type Props = {
  open: boolean;
  onClose: () => void;
  delaySeconds?: number;
  usageSeconds: number;
  listeners: number;
  mode: AudienceMode;
  onMode: (m: AudienceMode) => void;
  sendDelayMs: number;
  onDelay: (ms: number) => void;
  holdMode: HoldMode;
  onHoldMode: (m: HoldMode) => void;
  questionsPaused: boolean;
  onPauseQuestions: (p: boolean) => void;
  onDownloadText: () => void;
  onDownloadVtt: () => void;
  onEnd: () => void;
};

function Radio({ name, checked, onChange, title, body }: { name: string; checked: boolean; onChange: () => void; title: string; body: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-[10px] border p-3 ${checked ? "border-plum-7 bg-plum-2" : "border-line"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1.5 accent-plum-9" />
      <span><b className="block text-[15px]">{title}</b><span className="text-[13px] text-muted">{body}</span></span>
    </label>
  );
}

/** Session settings in a side sheet (full screen on phones). Esc closes it. */
export function SettingsSheet(p: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (p.open && !dialog.current?.open) dialog.current?.showModal();
    if (!p.open && dialog.current?.open) dialog.current.close();
  }, [p.open]);
  const stat = (value: string, label: string) => (
    <div className="rounded-[10px] bg-plum-2 p-3"><b className="block text-xl text-plum-11 tabular-nums">{value}</b><span className="text-xs text-muted">{label}</span></div>
  );
  return (
    <dialog ref={dialog} onClose={p.onClose} aria-labelledby="settings-title"
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[400px] border-l border-line bg-surface p-0 text-ink backdrop:bg-black/40" style={{ boxShadow: "var(--shadow-lg)" }}>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="settings-title" className="text-lg font-bold">Session settings</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close settings" onClick={p.onClose}><Icon name="x" /></button>
      </div>
      <div className="grid gap-6 overflow-y-auto p-5">
        <div className="grid grid-cols-3 gap-2">
          {stat(p.delaySeconds === undefined ? "–" : `${p.delaySeconds.toFixed(1)} s`, "Speech delay")}
          {stat(`${Math.floor(p.usageSeconds / 60)}:${String(Math.round(p.usageSeconds % 60)).padStart(2, "0")}`, "Minutes used")}
          {stat(String(p.listeners), "On phones")}
        </div>
        <fieldset className="grid gap-2"><legend className="lbl">Audience listens through</legend>
          <Radio name="mode" checked={p.mode === "room"} onChange={() => p.onMode("room")} title="Room speakers" body="This device plays the voice." />
          <Radio name="mode" checked={p.mode === "personal"} onChange={() => p.onMode("personal")} title="Personal devices" body="Each phone plays the voice." />
        </fieldset>
        <div>
          <label htmlFor="send-delay" className="lbl">Wait before speaking each line</label>
          <select id="send-delay" className="input" value={p.sendDelayMs} onChange={(e) => p.onDelay(Number(e.target.value))}>
            {[0, 500, 1000, 1500, 2000, 3000].map((ms) => <option key={ms} value={ms}>{ms === 0 ? "No wait" : `${ms / 1000} second${ms === 1000 ? "" : "s"}`}</option>)}
          </select>
          <p className="mt-1.5 text-[13px] text-muted">Time to drop a line before the room hears it.</p>
        </div>
        <fieldset className="grid gap-2"><legend className="lbl">While the voice is on hold</legend>
          <Radio name="hold" checked={p.holdMode === "queue"} onChange={() => p.onHoldMode("queue")} title="Keep new lines" body="They play in order when you resume." />
          <Radio name="hold" checked={p.holdMode === "drop"} onChange={() => p.onHoldMode("drop")} title="Drop new lines" body="Nothing you sign during hold is spoken." />
        </fieldset>
        <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-line p-3">
          <span className="flex-1"><b className="block text-[15px]">Pause questions</b><span className="text-[13px] text-muted">No one new gets the microphone.</span></span>
          <button type="button" role="switch" aria-checked={p.questionsPaused} aria-label="Pause questions" className="switch" onClick={() => p.onPauseQuestions(!p.questionsPaused)} />
        </label>
        <div className="flex items-center justify-between rounded-[10px] border border-line p-3 sm:hidden"><b className="text-[15px]">Light or dark</b><ThemeToggle className="btn" /></div>
        <div><p className="lbl">Keyboard</p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-[15px]">
            {[["H", "Hold or resume the voice"], ["D", "Drop the next line"], ["← →", "Previous or next slide"], ["Space", "Sign while held down (manual mode)"]].map(([k, v]) => (
              <div key={k} className="contents"><dt><span className="kbd">{k}</span></dt><dd className="m-0">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="grid gap-2"><p className="lbl">Transcript</p>
          <div className="flex flex-wrap gap-2"><button type="button" className="btn btn-sm" onClick={p.onDownloadText}><Icon name="download" size={16} />Text</button><button type="button" className="btn btn-sm" onClick={p.onDownloadVtt}><Icon name="download" size={16} />Captions (.vtt)</button></div>
        </div>
        <button type="button" className="btn btn-danger" onClick={p.onEnd}>End session</button>
      </div>
    </dialog>
  );
}
