import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import type { AudienceMode } from "@signstage/shared";
import { CameraStage } from "../components/live/CameraStage";
import { ConsoleTopBar } from "../components/live/ConsoleTopBar";
import { Lobby, SharePanel, type RoomOptions } from "../components/live/Lobby";
import { SettingsSheet } from "../components/live/SettingsSheet";
import { TranscriptRail } from "../components/live/TranscriptRail";
import { AppBar } from "../components/ui/AppBar";
import { Icon } from "../components/ui/Icon";
import { useOutputLevel } from "../lib/live/sound";
import { download, transcriptText, transcriptVtt } from "../lib/live/transcript";
import { useLiveRoom } from "../lib/live/useLiveRoom";
import { useRecognition } from "../lib/live/useRecognition";
import { useRoomMic } from "../lib/live/useRoomMic";
import { useRoomSpeaker } from "../lib/live/useRoomSpeaker";
import { usePresentation } from "../lib/usePresentation";
import { useTitle } from "../lib/useTitle";
import { track } from "../lib/analytics";

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable);
const OPTIONS_KEY = "signstage.roomOptions";
const readOptions = (): RoomOptions => {
  try {
    return { captionScreen: true, roomQuestions: true, shareQr: false, ...JSON.parse(sessionStorage.getItem(OPTIONS_KEY) ?? "{}") };
  } catch {
    return { captionScreen: true, roomQuestions: true, shareQr: false };
  }
};

export function Live() {
  const id = useParams().id ?? "";
  const { presentation, loadError } = usePresentation(id);
  const room = useLiveRoom(id);
  useTitle(presentation ? `Live: ${presentation.title}` : "Live");
  const [options, setOptionsState] = useState(readOptions);
  const setOptions = (o: RoomOptions) => { setOptionsState(o); sessionStorage.setItem(OPTIONS_KEY, JSON.stringify(o)); };
  const liveKey = room.roomCode ? `signstage.liveSince.${room.roomCode}` : "";
  const [startedNow, setLiveSince] = useState<number>();
  // After a reload, the session continues from when it started.
  const liveSince = startedNow ?? (liveKey ? Number(sessionStorage.getItem(liveKey)) || undefined : undefined);
  const [settings, setSettings] = useState(false);
  const [share, setShare] = useState(false);
  const [typed, setTyped] = useState("");

  const mode: AudienceMode = room.state?.audienceMode ?? room.pendingMode ?? "personal";
  const hold = room.state?.hold ?? false;
  const slideIndex = room.state?.slideIndex ?? 0;
  const slides = presentation?.slides ?? [];
  const speaker = useRoomSpeaker(room.socket, mode === "room", presentation?.voice.rate ?? 1);
  const level = useOutputLevel(speaker.element, speaker.playing);
  const { roomQuestion, sendLine } = room;
  const mic = useRoomMic(room.roomCode, roomQuestion);

  const slideRef = useRef(slideIndex);
  useEffect(() => { slideRef.current = slideIndex; }, [slideIndex]);
  const recognition = useRecognition(useCallback((line) => sendLine(line.id, line.rawText, slideRef.current, line.confidence), [sendLine]));

  const setSlide = (i: number) => slides.length && room.setSlide(Math.max(0, Math.min(slides.length - 1, i)));
  const delays = room.lines.filter((l) => l.delayMs !== undefined).sort((a, b) => a.createdAt - b.createdAt).slice(-3);
  const delaySeconds = delays.length ? delays.reduce((s, l) => s + (l.delayMs ?? 0), 0) / delays.length / 1000 : undefined;

  // Tell the audience the talk has begun (also after a reload or a reconnect).
  const { startPresenting } = room;
  const joined = room.state !== undefined;
  const presenting = room.state?.presenting ?? false;
  useEffect(() => {
    if (liveSince && joined && !presenting) startPresenting();
  }, [liveSince, joined, presenting, startPresenting]);

  async function start() {
    void speaker.unlock(); // the click lets this device play sound in room mode; never wait on it
    const since = Date.now();
    sessionStorage.setItem(liveKey, String(since));
    setLiveSince(since);
    void recognition.start();
    track("live_start", { mode: room.state?.audienceMode ?? "personal" });
  }

  const keys = useRef({ room, recognition, hold, setSlide, slideIndex });
  useEffect(() => { keys.current = { room, recognition, hold, setSlide, slideIndex }; });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      const k = keys.current;
      if (e.key === "h" || e.key === "H") k.room.setHold(!k.hold);
      else if (e.key === "ArrowRight") k.setSlide(k.slideIndex + 1);
      else if (e.key === "ArrowLeft") k.setSlide(k.slideIndex - 1);
      else if (e.key === "d" || e.key === "D") {
        const next = k.room.lines.filter((l) => l.status === "pending").sort((a, b) => a.createdAt - b.createdAt)[0];
        if (next) k.room.drop(next.id);
      } else if (e.code === "Space" && k.recognition.mode === "C" && k.recognition.phase === "live" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!e.repeat) k.recognition.startSigning();
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.code === "Space" && k.recognition.mode === "C" && k.recognition.phase === "live" && !isTyping(e.target) && !(e.target instanceof HTMLButtonElement)) k.recognition.stopSigning();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  if (loadError) return <div className="p-6"><p role="alert" className="card flex items-center gap-3 p-4"><Icon name="alert" className="text-danger" />{loadError}<Link to="/" className="btn ml-auto">Back to talks</Link></p></div>;
  if (!presentation) return <p role="status" className="p-6 text-muted">Loading…</p>;

  const ended = room.state?.status === "ended";
  const slug = presentation.title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase();
  const downloads = {
    text: () => {
      track("transcript_download", { format: "text" });
      download(`${slug}-transcript.txt`, transcriptText(presentation.title, room.lines, room.questions), "text/plain");
    },
    vtt: () => {
      track("transcript_download", { format: "vtt" });
      download(`${slug}-captions.vtt`, transcriptVtt(room.lines), "text/vtt");
    },
  };
  const errors = (
    <>
      {room.error && <p role="alert" className="card flex flex-wrap items-center gap-2 p-3 font-semibold text-danger"><Icon name="alert" />{room.error.message} ({room.error.code})<button type="button" className="btn btn-sm ml-auto" onClick={room.clearError}>Dismiss</button></p>}
      {!room.connected && <p role="status" className="card flex items-center gap-2 p-3 font-semibold text-hold"><Icon name="alert" />Reconnecting to the Seigai server…</p>}
    </>
  );

  if (ended) {
    return (
      <div className="page-glow min-h-dvh">
        <AppBar />
        <main id="main" className="mx-auto grid max-w-xl gap-4 px-4 py-16 text-center">
          <h1 className="text-3xl font-bold">Session ended</h1>
          <p className="text-muted">Download what was said, or go back to your talks.</p>
          <div className="flex flex-wrap justify-center gap-2"><button type="button" className="btn" onClick={downloads.text}><Icon name="download" />Transcript</button><button type="button" className="btn" onClick={downloads.vtt}><Icon name="download" />Captions (.vtt)</button><Link to="/" className="btn btn-primary">Back to talks</Link></div>
        </main>
      </div>
    );
  }

  if (!liveSince) {
    return (
      <div className="page-glow min-h-dvh">
        <AppBar start={<Link to="/" className="btn btn-ghost"><Icon name="arrow-l" />Talks</Link>}><span className="truncate text-muted max-sm:hidden">{presentation.title}</span></AppBar>
        <main id="main">
          <div className="mx-auto grid max-w-[1040px] gap-3 px-4 pt-4 sm:px-6">{errors}</div>
          <Lobby presentation={presentation} roomCode={room.roomCode} listeners={room.stats.listeners} mode={mode} onMode={room.setMode}
            speaker={speaker} options={options} onOptions={setOptions} onStart={() => void start()} />
        </main>
      </div>
    );
  }

  const output = mode === "room" ? (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn h-10 border-plum-5 bg-plum-2" onClick={() => setSettings(true)} aria-label="Room speakers: output level">
        <Icon name="speaker" />Room speakers
        <span aria-hidden="true" className="h-2 w-14 overflow-hidden rounded-full bg-plum-3"><span className="block h-full bg-gradient-to-r from-plum-7 to-plum-9 transition-[width] duration-75" style={{ width: `${(hold ? 0 : level) * 100}%` }} /></span>
      </button>
      {options.shareQr && room.roomCode && <button type="button" className="btn h-10 border-plum-5 bg-plum-2" onClick={() => setShare(true)}><Icon name="qr" />{room.roomCode}</button>}
    </div>
  ) : (
    <button type="button" className="btn h-10 border-plum-5 bg-plum-2" onClick={() => setShare(true)}>
      <Icon name="qr" />Room <span className="tracking-[0.14em]">{room.roomCode}</span><span className="inline-flex items-center gap-1 font-semibold text-muted"><Icon name="users" size={16} />{room.stats.listeners}</span>
    </button>
  );

  function speak(e: FormEvent) {
    e.preventDefault();
    if (!typed.trim()) return;
    room.sendLine(`typed-${crypto.randomUUID()}`, typed.trim(), slideIndex);
    track("typed_line");
    setTyped("");
  }

  return (
    <div className="min-h-dvh bg-bg">
      <ConsoleTopBar title={presentation.title} hold={hold} liveSince={liveSince} output={output} onHold={() => room.setHold(!hold)} onSettings={() => setSettings(true)} />
      <main id="main" className="grid gap-4 p-3 sm:p-5 lg:h-[calc(100dvh-64px)] lg:grid-cols-[minmax(0,1fr)_420px] lg:pt-4">
        <div className="flex min-h-0 flex-col gap-3">
          {errors}
          {speaker.blocked && mode === "room" && <button type="button" className="btn btn-primary" onClick={() => void speaker.unlock()}><Icon name="vol" />Turn on sound on this device</button>}
          <CameraStage recognition={recognition} slides={slides} slideIndex={slideIndex} hold={hold} delaySeconds={delaySeconds} onSlide={setSlide} />
          <form onSubmit={speak} className={`flex items-center gap-2 rounded-[14px] border bg-surface py-1.5 pr-1.5 pl-3.5 focus-within:border-plum-8 ${recognition.quotaOut ? "border-hold-line" : "border-plum-5"}`}>
            <Icon name="type" className="text-muted" />
            <label htmlFor="type-line" className="sr-only">Type a line to speak</label>
            <input id="type-line" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={1000} placeholder="Type a line to speak" className="h-11 min-w-0 flex-1 bg-transparent outline-none" />
            <button type="submit" className="btn btn-primary"><Icon name="send" /><span className="max-sm:sr-only">Speak</span></button>
          </form>
        </div>
        <TranscriptRail lines={room.lines} preview={recognition.preview} sendDelayMs={room.sendDelayMs} questions={room.questions} handQueue={room.stats.handQueueLength}
          roomMic={mode === "room" && options.roomQuestions ? mic : undefined} onDrop={room.drop} onAnswered={room.answered} onHide={room.hide} />
      </main>
      <SettingsSheet open={settings} onClose={() => setSettings(false)} delaySeconds={delaySeconds} usageSeconds={recognition.usageSeconds} listeners={room.stats.listeners}
        mode={mode} onMode={room.setMode} sendDelayMs={room.sendDelayMs} onDelay={room.setDelay} holdMode={room.holdMode} onHoldMode={(m) => room.setHold(hold, m)}
        questionsPaused={room.state?.questionsPaused ?? false} onPauseQuestions={room.pauseQuestions} onDownloadText={downloads.text} onDownloadVtt={downloads.vtt}
        onEnd={() => { setSettings(false); void recognition.stop(); room.end(); }} />
      {share && room.roomCode && <ShareDialog code={room.roomCode} listeners={room.stats.listeners} onClose={() => setShare(false)} />}
    </div>
  );
}

function ShareDialog({ code, listeners, onClose }: { code: string; listeners: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Audience link" className="m-auto w-[min(820px,calc(100vw-24px))] bg-transparent p-0 backdrop:bg-black/50">
      <div className="relative">
        <SharePanel code={code} listeners={listeners} />
        <button type="button" className="btn btn-icon absolute top-3 right-3" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="x" /></button>
      </div>
    </dialog>
  );
}
