import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DictionaryEntry, Presentation } from "@signstage/shared";
import { useTake, type Take, type TakePhase } from "../../lib/realtime/useTake";
import { TakeResult } from "./TakeResult";

const PHASE_TEXT: Record<TakePhase, string> = {
  idle: "Ready for a take",
  connecting: "Connecting…",
  waiting: "Waiting in line",
  ready: "Ready: start signing",
  signing: "● Signing",
  translating: "Translating…",
};

type Props = {
  presentation: Presentation;
  slideIndex: number;
  mock: boolean | undefined;
  onDictionary: (dictionary: DictionaryEntry[]) => void;
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName) || target.isContentEditable);

export function TakePanel({ presentation, slideIndex, mock, onDictionary }: Props) {
  const [takes, setTakes] = useState<Take[]>([]);
  const [typed, setTyped] = useState("");
  const take = useTake((t) => setTakes((old) => [t, ...old]));
  const video = useRef<HTMLVideoElement>(null);
  const busy = take.phase !== "idle";
  const { start, stop } = take;

  useEffect(() => {
    if (video.current) video.current.srcObject = take.stream;
  }, [take.stream]);

  // Space starts and stops a take, unless a control has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || isTyping(e.target)) return;
      e.preventDefault();
      if (busy) void stop();
      else void start(slideIndex);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, start, stop, slideIndex]);

  useEffect(() => () => takes.forEach((t) => t.recordingUrl && URL.revokeObjectURL(t.recordingUrl)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function submitTyped(e: FormEvent) {
    e.preventDefault();
    if (!typed.trim()) return;
    take.typed(typed.trim(), slideIndex);
    setTyped("");
  }

  const discard = (id: string) => setTakes((old) => old.filter((t) => t.id !== id));
  const [latest, ...history] = takes;

  return (
    <section aria-labelledby="take-heading" className="space-y-4">
      <h2 id="take-heading" className="text-xl font-semibold">Take (slide {slideIndex + 1})</h2>
      <div className="relative aspect-video overflow-hidden rounded-lg bg-stone-800">
        <video ref={video} autoPlay muted playsInline aria-label="Camera preview" className="h-full w-full object-cover" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[30%] inset-y-[8%] rounded-t-full border-4 border-dashed border-white/60" />
        <p className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-center text-base text-white">
          {mock && !take.stream ? "Mock mode: no camera, a saved take is replayed" : "Keep hands and face in the frame"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-primary min-w-40" onClick={() => void (busy ? stop() : start(slideIndex))} disabled={take.phase === "translating"}>
          {busy ? "Stop take" : "Start take"}
        </button>
        <p role="status" className="font-semibold">
          {PHASE_TEXT[take.phase]}
          {take.phase === "waiting" && take.queuePosition ? ` (you are #${take.queuePosition})` : ""}
        </p>
      </div>
      <p className="text-base">Press Space to start or stop a take.</p>
      {take.preview && <p className="italic text-stone-700 dark:text-stone-300">{take.preview}</p>}
      {take.error && (
        <p role="alert" className="rounded-lg border-2 border-red-700 p-3 font-semibold text-red-900 dark:border-red-300 dark:text-red-200">
          {take.error.message} ({take.error.code})
        </p>
      )}
      {mock && (
        <form onSubmit={submitTyped} className="flex flex-wrap gap-2">
          <label htmlFor="typed-take" className="w-full font-semibold">Mock: type what IRIS heard</label>
          <input id="typed-take" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="we use cafka for streams" className="min-h-12 flex-1 rounded-lg border-2 border-stone-500 bg-white px-3 dark:bg-stone-900" />
          <button type="submit" className="btn">Use as take</button>
        </form>
      )}
      {latest && (
        <TakeResult
          key={latest.id}
          presentationId={presentation.id}
          take={latest}
          dictionary={presentation.dictionary}
          onLearned={(dictionary) => onDictionary(dictionary)}
          onRetake={() => void start(slideIndex)}
          onDiscard={() => discard(latest.id)}
        />
      )}
      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">Earlier takes ({history.length})</summary>
          <ul className="mt-2 space-y-3">
            {history.map((t) => (
              <li key={t.id} className="space-y-1">
                <p>Slide {t.slideIndex + 1}: {t.rawText}</p>
                {t.recordingUrl && <video src={t.recordingUrl} controls aria-label="Take recording" className="w-64 rounded" />}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
