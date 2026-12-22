import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { DictionaryEntry, Presentation } from "@signstage/shared";
import { useTake, type Take, type TakePhase } from "../../lib/realtime/useTake";
import { Icon } from "../ui/Icon";
import { TakeResult } from "./TakeResult";
import { track } from "../../lib/analytics";

const PHASE: Record<TakePhase, string> = {
  idle: "Camera ready",
  connecting: "Connecting…",
  waiting: "Waiting in line",
  ready: "Ready: start signing",
  signing: "Signing",
  translating: "Translating…",
};

type Props = { presentation: Presentation; slideIndex: number; mock: boolean | undefined; onDictionary: (d: DictionaryEntry[]) => void };

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(t.tagName) || t.isContentEditable);

export function TakePanel({ presentation, slideIndex, mock, onDictionary }: Props) {
  const [takes, setTakes] = useState<Take[]>([]);
  const [typed, setTyped] = useState("");
  const take = useTake((t) => setTakes((old) => [t, ...old]));
  const video = useRef<HTMLVideoElement>(null);
  const busy = take.phase !== "idle";
  const { start: startTake, stop } = take;
  const start = useCallback((slide: number) => {
    track("rehearse_take");
    return startTake(slide);
  }, [startTake]);

  useEffect(() => {
    if (video.current) video.current.srcObject = take.stream;
  }, [take.stream]);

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

  function submitTyped(e: FormEvent) {
    e.preventDefault();
    if (!typed.trim()) return;
    take.typed(typed.trim(), slideIndex);
    track("rehearse_take", { typed: true });
    setTyped("");
  }

  const [latest, ...history] = takes;
  return (
    <section aria-label="Practice" className="grid gap-5">
      <div className="cam-bg relative aspect-video overflow-hidden rounded-[20px]">
        <video ref={video} autoPlay muted playsInline aria-label="Camera preview" className="h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute bottom-0 left-1/2 h-[82%] w-[34%] -translate-x-1/2 rounded-t-full border-2 border-b-0 border-dashed border-white/30" />
        <span role="status" className={`absolute top-3 left-3 inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-bold sm:top-4 sm:left-4 ${take.phase === "signing" ? "bg-[#efe3fb] text-[#4a2470]" : "glass"}`}>
          <Icon name={take.phase === "signing" ? "sign" : "video"} />
          {PHASE[take.phase]}{take.phase === "waiting" && take.queuePosition ? ` (#${take.queuePosition})` : ""}
          {take.phase === "signing" && <span className="waves" aria-hidden="true"><i /><i /><i /></span>}
        </span>
        <span className="glass absolute bottom-3 left-1/2 inline-flex h-8 -translate-x-1/2 items-center rounded-full px-3 text-[13px] font-semibold whitespace-nowrap max-sm:hidden">
          {mock && !take.stream ? "Mock mode: a saved take is replayed" : "Keep your hands and face inside the outline"}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={() => void (busy ? stop() : start(slideIndex))} disabled={take.phase === "translating"}
          className="btn btn-primary h-[54px] rounded-full pr-7 pl-5 text-[17px] font-extrabold">
          <span className={`size-3.5 rounded-full ${busy ? "rounded-[3px] bg-white" : "bg-[#ef4444]"}`} aria-hidden="true" />
          {busy ? "Stop take" : "Start take"}
        </button>
        <span className="text-[15px] text-muted">or press <span className="kbd">Space</span></span>
      </div>
      {take.preview && <p className="text-center text-lg text-muted italic">{take.preview}</p>}
      {take.notice && !take.error && (
        <p role="status" className="card flex items-start gap-2 p-3 text-[15px]"><Icon name="info" className="mt-0.5 text-plum-9" />{take.notice}</p>
      )}
      {take.error && (
        <p role="alert" className="card flex items-center gap-2 border-danger p-3 font-semibold text-danger"><Icon name="alert" />{take.error.message} ({take.error.code})</p>
      )}
      {mock && (
        <form onSubmit={submitTyped} className="card grid gap-2 p-4 sm:flex sm:items-end">
          <div className="flex-1">
            <label htmlFor="typed-take" className="lbl">Mock: type what IRIS heard</label>
            <input id="typed-take" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="we use cafka for streams" className="input" />
          </div>
          <button type="submit" className="btn">Use as take</button>
        </form>
      )}
      {latest && (
        <TakeResult key={latest.id} presentationId={presentation.id} take={latest} number={takes.length} dictionary={presentation.dictionary}
          onLearned={onDictionary} onRetake={() => void start(slideIndex)} onDiscard={() => setTakes((old) => old.filter((t) => t.id !== latest.id))} />
      )}
      {history.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer font-bold">Earlier takes ({history.length})</summary>
          <ul className="mt-3 grid gap-3">
            {history.map((t) => (
              <li key={t.id} className="grid gap-1">
                <span><span className="text-muted">Slide {t.slideIndex + 1}:</span> {t.rawText}</span>
                {t.recordingUrl && <video src={t.recordingUrl} controls aria-label="Take recording" className="w-full max-w-xs rounded-lg" />}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
