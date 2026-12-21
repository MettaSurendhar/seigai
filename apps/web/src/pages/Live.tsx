import { useCallback, useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { CameraStage } from "../components/live/CameraStage";
import { LiveStrip } from "../components/live/LiveStrip";
import { QuestionsPanel } from "../components/live/QuestionsPanel";
import { RoomDialog } from "../components/live/RoomDialog";
import { ShortcutsDialog } from "../components/live/ShortcutsDialog";
import { TopBar } from "../components/live/TopBar";
import { TypeLine } from "../components/live/TypeLine";
import { useLiveRoom } from "../lib/live/useLiveRoom";
import { download, transcriptText, transcriptVtt } from "../lib/live/transcript";
import { useRecognition } from "../lib/live/useRecognition";
import { usePresentation } from "../lib/usePresentation";
import { useTitle } from "../lib/useTitle";

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable);

export function Live() {
  const id = useParams().id ?? "";
  const { presentation, loadError } = usePresentation(id);
  const room = useLiveRoom(id);
  useTitle(presentation ? `Live: ${presentation.title}` : "Live");
  const slideIndex = room.state?.slideIndex ?? 0;
  const slideRef = useRef(slideIndex);
  useEffect(() => {
    slideRef.current = slideIndex;
  }, [slideIndex]);
  const { sendLine } = room;
  const recognition = useRecognition(
    useCallback((line) => sendLine(line.id, line.rawText, slideRef.current, line.confidence), [sendLine]),
  );
  const roomDialog = useRef<HTMLDialogElement>(null);
  const shortcuts = useRef<HTMLDialogElement>(null);
  const hold = room.state?.hold ?? false;
  const slides = presentation?.slides ?? [];

  const setSlide = (i: number) => slides.length && room.setSlide(Math.max(0, Math.min(slides.length - 1, i)));
  const delays = room.lines.filter((l) => l.delayMs !== undefined).sort((a, b) => a.createdAt - b.createdAt).slice(-3);
  const delaySeconds = delays.length ? delays.reduce((s, l) => s + l.delayMs!, 0) / delays.length / 1000 : undefined;
  const slow = delays.length === 3 && delays.every((l) => l.delayMs! > 5000);

  const keys = useRef({ room, recognition, hold, setSlide, slideIndex });
  useEffect(() => {
    keys.current = { room, recognition, hold, setSlide, slideIndex };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = keys.current;
      if (e.key === "h" || e.key === "H") k.room.setHold(!k.hold);
      else if (e.key === "ArrowRight") k.setSlide(k.slideIndex + 1);
      else if (e.key === "ArrowLeft") k.setSlide(k.slideIndex - 1);
      else if (e.key === "d" || e.key === "D") {
        const pending = k.room.lines.filter((l) => l.status === "pending").sort((a, b) => b.createdAt - a.createdAt)[0];
        if (pending) k.room.drop(pending.id);
      } else if (e.key === "?") shortcuts.current?.showModal();
      else if (e.code === "Space" && k.recognition.mode === "C" && k.recognition.phase === "live" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!e.repeat) k.recognition.startSigning();
      } else return;
    };
    const up = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.code === "Space" && k.recognition.mode === "C" && k.recognition.phase === "live" && !isTyping(e.target) && !(e.target instanceof HTMLButtonElement)) {
        k.recognition.stopSigning();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  if (loadError) return <p role="alert">{loadError} <Link to="/" className="btn">Back to home</Link></p>;
  if (!presentation) return <p role="status">Loading…</p>;

  const ended = room.state?.status === "ended";
  const slug = presentation.title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase();
  const exportButtons = (
    <div className="flex flex-wrap gap-3">
      <button type="button" className="btn" onClick={() => download(`${slug}-transcript.txt`, transcriptText(presentation.title, room.lines, room.questions), "text/plain")}>
        Download transcript (.txt)
      </button>
      <button type="button" className="btn" onClick={() => download(`${slug}-captions.vtt`, transcriptVtt(room.lines), "text/vtt")}>
        Download captions (.vtt)
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <TopBar
        title={presentation.title}
        roomCode={room.roomCode}
        listeners={room.stats.listeners}
        connected={room.connected}
        delaySeconds={delaySeconds}
        usageSeconds={recognition.usageSeconds}
        hold={hold}
        holdMode={room.holdMode}
        sendDelayMs={room.sendDelayMs}
        onRoom={() => roomDialog.current?.showModal()}
        onHold={() => room.setHold(!hold)}
        onHoldMode={(mode) => room.setHold(hold, mode)}
        onDelay={room.setDelay}
        onEnd={() => {
          void recognition.stop();
          room.end();
        }}
        onShortcuts={() => shortcuts.current?.showModal()}
      />
      {room.error && (
        <p role="alert" className="rounded-lg border-2 border-red-700 p-3 font-semibold text-red-900 dark:border-red-300 dark:text-red-200">
          {room.error.message} ({room.error.code}) <button type="button" className="btn ml-2 min-h-10" onClick={room.clearError}>Dismiss</button>
        </p>
      )}
      {recognition.error && recognition.phase !== "live" && (
        <p role="alert" className="rounded-lg border-2 border-red-700 p-3 font-semibold text-red-900 dark:border-red-300 dark:text-red-200">
          Sign-Speak: {recognition.error.message} ({recognition.error.code})
        </p>
      )}
      {slow && <p role="status" className="font-semibold text-amber-900 dark:text-amber-200">Speech is more than 5 s behind. Try a shorter send delay.</p>}
      {ended ? (
        <div className="space-y-3 rounded-xl border-2 p-6">
          <p className="text-2xl font-bold">Session ended.</p>
          {exportButtons}
          <Link to="/" className="btn">Back to home</Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[28%_1fr]">
          <div className="order-2 max-h-[55vh] lg:order-1">
            <QuestionsPanel
              questions={room.questions}
              handQueueLength={room.stats.handQueueLength}
              paused={room.state?.questionsPaused ?? false}
              onPause={room.pauseQuestions}
              onAnswered={room.answered}
              onHide={room.hide}
            />
          </div>
          <div className="order-1 space-y-3 lg:order-2">
            <CameraStage recognition={recognition} slides={slides} slideIndex={slideIndex} onSlide={setSlide} />
            <TypeLine highlight={recognition.quotaOut} onSend={(text) => room.sendLine(`typed-${crypto.randomUUID()}`, text, slideIndex)} />
          </div>
        </div>
      )}
      <LiveStrip lines={room.lines} preview={recognition.preview} hold={hold} sendDelayMs={room.sendDelayMs} onDrop={room.drop} />
      {!ended && room.lines.length > 0 && exportButtons}
      {room.roomCode && <RoomDialog ref={roomDialog} roomCode={room.roomCode} />}
      <ShortcutsDialog ref={shortcuts} />
    </div>
  );
}
