import { useEffect, useRef, useState } from "react";
import type { VoiceSettings } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { previewVoice } from "../../lib/presentationApi";
import { Icon } from "../ui/Icon";

const SAMPLE = "Hello everyone, thank you for coming. Let's begin.";

/** Voice choice and a preview with a visible progress bar (the presenter may not hear it). */
export function VoicePanel({ voice, onChange }: { voice: VoiceSettings; onChange: (v: VoiceSettings) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);

  async function preview() {
    setError("");
    setState("loading");
    try {
      const url = URL.createObjectURL(await previewVoice({ voice, text: SAMPLE }));
      audio.current?.pause();
      const a = new Audio(url);
      a.playbackRate = voice.rate;
      a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
      a.onended = () => { setState("idle"); setProgress(1); URL.revokeObjectURL(url); };
      audio.current = a;
      setProgress(0);
      setState("playing");
      await a.play();
    } catch (e) {
      setState("idle");
      setError(e instanceof ApiError ? e.message : "The preview could not play. Check the sound on this device.");
    }
  }

  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label="Voice" className="grid grid-cols-2 gap-2">
        {(["female", "male"] as const).map((g) => (
          <button key={g} type="button" role="radio" aria-checked={voice.gender === g} onClick={() => onChange({ ...voice, gender: g })}
            className={`rounded-[10px] border p-3 text-left ${voice.gender === g ? "border-plum-9 bg-plum-3 shadow-[inset_0_0_0_1px_var(--p9)]" : "border-line bg-surface"}`}>
            <b className="block">{g === "female" ? "Female" : "Male"}</b><span className="text-sm text-muted">Sign-Speak voice</span>
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="speed" className="lbl">Speed {voice.rate.toFixed(2)}×</label>
        <input id="speed" type="range" min={0.8} max={1.3} step={0.05} value={voice.rate} onChange={(e) => onChange({ ...voice, rate: Number(e.target.value) })} className="w-full accent-plum-9" />
      </div>
      <p className="text-sm text-muted">Tone needs an expressive voice. The Sign-Speak voices have one tone.</p>
      <button type="button" className="btn" onClick={() => void preview()} disabled={state === "loading"}>
        <Icon name="play" />{state === "loading" ? "Loading…" : state === "playing" ? "Playing…" : "Preview voice"}
      </button>
      <div role="progressbar" aria-label="Preview playing" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-2 overflow-hidden rounded-full bg-plum-3">
        <div className="h-full bg-gradient-to-r from-plum-7 to-plum-9 transition-[width]" style={{ width: `${progress * 100}%` }} />
      </div>
      <p role="status" className="sr-only">{state === "playing" ? "Voice preview is playing" : ""}</p>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
