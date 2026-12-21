import { useEffect, useRef } from "react";
import type { Slide } from "@signstage/shared";
import type { useRecognition } from "../../lib/live/useRecognition";

type Recognition = ReturnType<typeof useRecognition>;

const BANNER: Record<Recognition["phase"], string> = {
  off: "Not started",
  connecting: "Connecting…",
  waiting: "Waiting",
  live: "● Live",
  reconnecting: "Reconnecting…",
  ended: "Ended",
};

const REASON: Record<string, string> = {
  idle: "No signing for a minute, so recognition stopped to save minutes.",
  max_session: "The session time limit was reached.",
  quota_exceeded: "Sign-Speak minutes are used up. You can keep going by typing lines to speak.",
  hung_up: "You stopped recognition.",
};

type Props = {
  recognition: Recognition;
  slides: Slide[];
  slideIndex: number;
  onSlide: (index: number) => void;
};

/** Camera, signing indicator, connection banner, recognition controls and slide thumbnail. */
export function CameraStage({ recognition: r, slides, slideIndex, onSlide }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = r.stream;
  }, [r.stream]);
  const running = r.phase === "connecting" || r.phase === "waiting" || r.phase === "live" || r.phase === "reconnecting";
  const slide = slides[slideIndex];
  const manual = r.mode === "C";

  return (
    <div className="relative mx-auto aspect-video max-h-[48vh] w-full overflow-hidden rounded-xl bg-stone-800 text-white">
      <video ref={video} autoPlay muted playsInline aria-label="Your camera" className="h-full w-full object-cover" />
      {!r.stream && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-xl">
          {r.mock && running ? "Mock mode: replaying a saved talk, no camera" : "Your camera appears here when you start."}
        </p>
      )}
      <div className="absolute top-3 left-3 flex flex-wrap gap-2">
        <span role="status" className="rounded-full bg-black/75 px-4 py-2 text-xl font-bold">
          {BANNER[r.phase]}
          {r.phase === "waiting" && r.queuePosition ? ` (#${r.queuePosition} in line)` : ""}
          {r.mode ? ` · Mode ${r.mode}` : ""}
        </span>
        {running && (
          <span className={`rounded-full px-4 py-2 text-xl font-bold ${r.signing || r.recognizing ? "bg-green-700" : "bg-black/75"}`}>
            {r.signing || r.recognizing ? "● Signing detected" : "○ Idle"}
          </span>
        )}
      </div>
      {r.phase === "ended" && r.endedReason && (
        <p role="alert" className="absolute inset-x-3 top-20 rounded-lg bg-black/80 p-3 text-lg">
          {REASON[r.endedReason] ?? `Recognition ended (${r.endedReason}).`} {r.endedReason !== "quota_exceeded" && "Press Start to continue."}
        </p>
      )}
      <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
        {running ? (
          <button type="button" className="btn border-white bg-black/75 text-white dark:border-white dark:text-white" onClick={() => void r.stop()}>Stop recognition</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void r.start()} disabled={r.quotaOut}>
            {r.phase === "off" ? "Start" : "Start again"}
          </button>
        )}
        {manual && r.phase === "live" && (
          <button
            type="button"
            className={`btn border-white text-white dark:border-white dark:text-white ${r.recognizing ? "bg-green-700" : "bg-black/75"}`}
            aria-pressed={r.recognizing}
            onClick={() => (r.recognizing ? r.stopSigning() : r.startSigning())}
          >
            {r.recognizing ? "Stop signing" : "Start signing"}
          </button>
        )}
      </div>
      {slides.length > 0 && (
        <div className="absolute right-3 bottom-3 w-56 rounded-lg bg-black/75 p-2">
          {slide?.imageDataUrl ? <img src={slide.imageDataUrl} alt={`Slide ${slideIndex + 1}`} className="rounded" /> : <p className="text-sm">{slide?.text.slice(0, 120)}</p>}
          <div className="mt-2 flex items-center justify-between">
            <button type="button" className="btn min-h-10 border-white bg-black/60 px-3 text-white dark:border-white dark:text-white" onClick={() => onSlide(slideIndex - 1)} disabled={slideIndex === 0} aria-label="Previous slide">←</button>
            <span>{slideIndex + 1} / {slides.length}</span>
            <button type="button" className="btn min-h-10 border-white bg-black/60 px-3 text-white dark:border-white dark:text-white" onClick={() => onSlide(slideIndex + 1)} disabled={slideIndex >= slides.length - 1} aria-label="Next slide">→</button>
          </div>
        </div>
      )}
    </div>
  );
}
