import { useEffect, useRef, useState } from "react";
import type { VoiceSettings } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { previewVoice } from "../../lib/presentationApi";

const SAMPLE = "Hello everyone, thank you for coming. Let's begin.";
const TONES = ["calm", "warm", "energetic", "formal"] as const;

export function VoicePanel({ voice, onChange }: { voice: VoiceSettings; onChange: (voice: VoiceSettings) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const expressive = voice.provider !== "signspeak";

  useEffect(() => () => audio.current?.pause(), []);

  async function preview() {
    setError("");
    setState("loading");
    try {
      const blob = await previewVoice({ voice, text: SAMPLE });
      const url = URL.createObjectURL(blob);
      audio.current?.pause();
      const a = new Audio(url);
      a.playbackRate = voice.rate;
      a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
      a.onended = () => {
        setState("idle");
        setProgress(1);
        URL.revokeObjectURL(url);
      };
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
    <section aria-labelledby="voice-heading" className="space-y-3">
      <h2 id="voice-heading" className="text-xl font-semibold">Voice</h2>
      <fieldset className="flex gap-4">
        <legend className="font-semibold">Gender</legend>
        {(["female", "male"] as const).map((g) => (
          <label key={g} className="flex min-h-10 items-center gap-2">
            <input type="radio" name="gender" checked={voice.gender === g} onChange={() => onChange({ ...voice, gender: g })} className="size-5" />
            {g === "female" ? "Female" : "Male"}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-wrap gap-4" disabled={!expressive} aria-describedby="tone-help">
        <legend className="font-semibold">Tone</legend>
        {TONES.map((t) => (
          <label key={t} className="flex min-h-10 items-center gap-2 capitalize">
            <input type="radio" name="tone" checked={voice.tone === t} onChange={() => onChange({ ...voice, tone: t })} className="size-5" />
            {t}
          </label>
        ))}
      </fieldset>
      {!expressive && <p id="tone-help" className="text-base">Tone needs an expressive voice. The Sign-Speak voices have one tone.</p>}
      <label className="block">
        <span className="font-semibold">Speed: {voice.rate.toFixed(2)}×</span>
        <input type="range" min={0.8} max={1.3} step={0.05} value={voice.rate} onChange={(e) => onChange({ ...voice, rate: Number(e.target.value) })} className="w-full" />
      </label>
      <button type="button" className="btn" onClick={() => void preview()} disabled={state === "loading"}>
        {state === "loading" ? "Loading…" : state === "playing" ? "Playing… (play again)" : "Preview voice"}
      </button>
      <div role="progressbar" aria-label="Preview playing" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-3 overflow-hidden rounded-full bg-stone-300 dark:bg-stone-700">
        <div className="h-full bg-blue-800 transition-[width] dark:bg-blue-300" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="text-base" role="status">{state === "playing" ? "▶ Voice is playing" : ""}</p>
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
    </section>
  );
}
