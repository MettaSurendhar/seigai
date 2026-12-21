import { useEffect, useRef, useState } from "react";
import type { RealtimeMode } from "@signstage/shared";
import { downloadLog, EventLog } from "../components/EventLog";
import { RealtimeStatus } from "../components/RealtimeStatus";
import { getHealth, getUsage } from "../lib/api";
import { useRealtime } from "../lib/realtime/useRealtime";
import { fixtures } from "../mock/fixtures";

const MODES: { value: RealtimeMode | "auto"; label: string }[] = [
  { value: "auto", label: "Auto (A, then B, then C)" },
  { value: "A", label: "A: continuous + auto start" },
  { value: "B", label: "B: auto start" },
  { value: "C", label: "C: manual start/stop" },
];

/** Hidden developer page for the Sign-Speak real-time spike (milestone M1). */
export function DevRealtime() {
  const { state, log, connect, startSigning, stopSigning, hangUp } = useRealtime();
  const [mode, setMode] = useState<RealtimeMode | "auto">("auto");
  const [fixtureName, setFixtureName] = useState(fixtures[0]?.name);
  const [mock, setMock] = useState<boolean>();
  const [usage, setUsage] = useState("");
  const video = useRef<HTMLVideoElement>(null);

  const active = state.status === "connecting" || state.status === "waiting" || state.status === "live";

  useEffect(() => {
    getHealth().then((h) => setMock(h.mock), () => undefined);
  }, []);

  useEffect(() => {
    if (active) return;
    getUsage().then(
      (u) => setUsage(`${(u.usedSeconds / 60).toFixed(1)} of ${u.limitSeconds === null ? "unlimited" : (u.limitSeconds / 60).toFixed(0)} minutes used in 30 days${u.mock ? " (mock)" : ""}`),
      (e: Error) => setUsage(`Usage unavailable: ${e.message}`),
    );
  }, [active]);

  const onStream = (stream: MediaStream | null) => {
    if (video.current) video.current.srcObject = stream;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Real-time test</h1>
      <p
        className={`rounded-lg border-2 p-3 font-semibold ${mock === false ? "border-red-700 text-red-900 dark:border-red-300 dark:text-red-200" : "border-stone-400"}`}
      >
        {mock === undefined ? "Checking server mode…" : mock ? "Mock mode: replays a saved event log. No minutes used." : "REAL mode: every connected second uses Sign-Speak minutes. Hang up as soon as you are done."}
      </p>
      <p>{usage}</p>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 font-semibold">
          Mode
          <select value={mode} disabled={active} onChange={(e) => setMode(e.target.value as RealtimeMode | "auto")} className="min-h-12 rounded-lg border-2 border-stone-500 bg-white px-3 font-normal dark:bg-stone-900">
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </label>
        {mock && (
          <label className="flex flex-col gap-1 font-semibold">
            Event log to replay
            <select value={fixtureName} disabled={active} onChange={(e) => setFixtureName(e.target.value)} className="min-h-12 rounded-lg border-2 border-stone-500 bg-white px-3 font-normal dark:bg-stone-900">
              {fixtures.map((f) => (
                <option key={f.name} value={f.name}>{f.name} (mode {f.mode})</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-primary" disabled={active || mock === undefined} onClick={() => void connect({ mode, fixtureName, onStream })}>
          {mock ? "Connect" : "Connect (uses minutes)"}
        </button>
        <button type="button" className="btn" disabled={state.status !== "live"} onClick={startSigning}>Start signing</button>
        <button type="button" className="btn" disabled={state.status !== "live"} onClick={stopSigning}>Stop signing</button>
        <button type="button" className="btn" disabled={!active} onClick={() => void hangUp()}>Hang up</button>
        <button type="button" className="btn" disabled={log.length === 0} onClick={() => downloadLog(log, state.mode)}>Save event log</button>
      </div>
      <p className="text-base">Start/Stop are only needed in mode C. Sessions end by themselves after the time limit or a minute with no signing.</p>

      {state.error && (
        <p role="alert" className="rounded-lg border-2 border-red-700 p-3 font-semibold text-red-900 dark:border-red-300 dark:text-red-200">
          {state.error.code}: {state.error.message}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <video ref={video} autoPlay muted playsInline aria-label="Camera preview" className="aspect-video w-full rounded-lg bg-stone-800" />
          <RealtimeStatus state={state} />
        </div>
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Transcript</h2>
          <ul className="space-y-1">
            {state.preview.segments.map((s) => (
              <li key={s.id} className={s.status === "final" ? "" : "italic text-stone-600 dark:text-stone-400"}>
                {s.text} <span className="text-sm">({s.status ?? "in progress"})</span>
              </li>
            ))}
            {state.preview.segments.length === 0 && state.preview.text && <li className="italic">{state.preview.text}</li>}
          </ul>
          <ol className="space-y-1">
            {state.transcripts.map((t) => (
              <li key={t.itemId}>
                {t.text} <span className="text-sm">(confidence {t.confidence?.toFixed(2) ?? "–"})</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <h2 className="text-xl font-semibold">Events ({log.length})</h2>
      <EventLog log={log} />
    </div>
  );
}
