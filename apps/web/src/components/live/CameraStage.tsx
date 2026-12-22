import { useEffect, useRef } from "react";
import type { Slide } from "@signstage/shared";
import type { useRecognition } from "../../lib/live/useRecognition";
import { Icon } from "../ui/Icon";

type Recognition = ReturnType<typeof useRecognition>;

const STATUS: Record<Recognition["phase"], string> = {
  off: "Not started",
  connecting: "Connecting…",
  waiting: "Waiting",
  live: "Ready",
  reconnecting: "Reconnecting…",
  ended: "Recognition stopped",
};
const REASON: Record<string, string> = {
  idle: "No signing for a minute, so recognition stopped to save minutes.",
  max_session: "The session time limit was reached.",
  quota_exceeded: "Sign-Speak minutes are used up. You can keep going by typing lines to speak.",
  hung_up: "You stopped recognition.",
};

type Props = { recognition: Recognition; slides: Slide[]; slideIndex: number; hold: boolean; delaySeconds?: number; onSlide: (i: number) => void };

export function CameraStage({ recognition: r, slides, slideIndex, hold, delaySeconds, onSlide }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = r.stream;
  }, [r.stream]);
  const running = ["connecting", "waiting", "live", "reconnecting"].includes(r.phase);
  const signing = r.phase === "live" && (r.signing || r.recognizing);
  const slide = slides[slideIndex];

  return (
    <div className="cam-bg relative aspect-video w-full overflow-hidden rounded-[20px] lg:aspect-auto lg:min-h-0 lg:flex-1">
      <video ref={video} autoPlay muted playsInline aria-label="Your camera" className="h-full w-full object-cover" />
      {!r.stream && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-zinc-300">
          {r.mock && running ? "Mock mode: replaying a saved talk, no camera" : "Your camera appears here when recognition starts."}
        </p>
      )}
      <div className="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
        <span role="status" className={`inline-flex h-9 items-center gap-2 rounded-full px-3 text-sm font-bold ${signing ? "bg-[#efe3fb] text-[#4a2470] shadow-[0_6px_18px_-6px_rgba(154,95,208,.7)]" : "glass"}`}>
          <Icon name="sign" />
          {signing ? "Signing detected" : running ? STATUS[r.phase] : STATUS[r.phase]}
          {r.phase === "waiting" && r.queuePosition ? ` (#${r.queuePosition})` : ""}
          {signing && <span className="waves" aria-hidden="true"><i /><i /><i /></span>}
          {r.mode && <span className="font-semibold opacity-70 max-sm:hidden">· mode {r.mode}</span>}
        </span>
        {delaySeconds !== undefined && <span className="glass inline-flex h-9 items-center rounded-full px-3 text-sm font-bold">Delay {delaySeconds.toFixed(1)} s</span>}
      </div>
      {hold && (
        <div role="status" className="absolute inset-0 grid place-items-center bg-[rgba(90,55,10,.22)] p-4 shadow-[inset_0_0_0_4px_var(--hold-line)]">
          <div className="flex items-center gap-2.5 rounded-[14px] px-5 py-3.5 text-center font-extrabold text-[#1f1300]" style={{ background: "var(--hold-line)" }}>
            <Icon name="pause" />Voice on hold. New lines wait. Press H to resume.
          </div>
        </div>
      )}
      {r.phase === "ended" && r.endedReason && (
        <p role="alert" className="glass absolute inset-x-3 top-16 rounded-[12px] p-3 sm:inset-x-4">{REASON[r.endedReason] ?? (r.error?.code === r.endedReason ? r.error.message : `Recognition ended (${r.endedReason}).`)}</p>
      )}
      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 sm:bottom-4 sm:left-4">
        {running ? (
          <button type="button" className="btn glass border-white/20 text-white hover:bg-black/70" onClick={() => void r.stop()}>Stop recognition</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void r.start()} disabled={r.quotaOut}><Icon name="play" />{r.phase === "off" ? "Start recognition" : "Start again"}</button>
        )}
        {r.mode === "C" && r.phase === "live" && (
          <button type="button" aria-pressed={r.recognizing} className="btn glass border-white/20 text-white" onClick={() => (r.recognizing ? r.stopSigning() : r.startSigning())}>
            {r.recognizing ? "Stop signing" : "Start signing"}
          </button>
        )}
      </div>
      {slides.length > 0 && (
        <div className="glass absolute right-3 bottom-3 flex items-center gap-2.5 rounded-[14px] p-2 sm:right-4 sm:bottom-4">
          <div className="w-[110px] overflow-hidden rounded-md bg-white max-sm:hidden sm:w-[132px]">
            {slide?.imageDataUrl ? <img src={slide.imageDataUrl} alt={`Slide ${slideIndex + 1}`} className="aspect-video w-full object-cover" /> : <p className="aspect-video p-1.5 text-[9px] leading-tight text-zinc-800">{slide?.text.slice(0, 80)}</p>}
          </div>
          <div className="grid justify-items-center gap-1.5 text-[13px] text-white">
            <span>Slide {slideIndex + 1} of {slides.length}</span>
            <div className="flex gap-1">
              <button type="button" className="grid size-9 place-items-center rounded-lg border border-white/20 bg-white/10 disabled:opacity-40" aria-label="Previous slide" onClick={() => onSlide(slideIndex - 1)} disabled={slideIndex === 0}><Icon name="chev-l" /></button>
              <button type="button" className="grid size-9 place-items-center rounded-lg border border-white/20 bg-white/10 disabled:opacity-40" aria-label="Next slide" onClick={() => onSlide(slideIndex + 1)} disabled={slideIndex >= slides.length - 1}><Icon name="chev-r" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
