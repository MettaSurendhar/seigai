import { useCallback, useEffect, useRef, useState } from "react";
import { fixtureFor } from "../../mock/fixtures";
import { ApiError, mintRealtimeSecret } from "../api";
import { MockRealtime } from "../mockRealtime";
import { SignSpeakWebRtc } from "../signspeakRealtime";
import { RealtimeError, type LoggedEvent } from "./events";
import { RealtimeSession } from "./session";
import { collectTake, takeQuiet, takeSettled } from "./take";

export type Take = {
  id: string;
  rawText: string;
  segmentIds: string[];
  confidence: number | null;
  slideIndex: number;
  /** Local recording of the take (real mode only). */
  recordingUrl?: string;
};

export type TakePhase = "idle" | "connecting" | "waiting" | "ready" | "signing" | "translating";

const SETTLE_TIMEOUT_MS = 8000;
/** With no signing seen at all, wait only this long for a late start before hanging up. */
const QUIET_GRACE_MS = 1500;

/** One rehearsal take at a time: connect, sign, stop, collect what IRIS heard, hang up. */
export function useTake(onTake: (take: Take) => void) {
  const [phase, setPhase] = useState<TakePhase>("idle");
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [error, setError] = useState<{ code: string; message: string }>();
  /** A gentle note, for example when a take ends without any recognised signing. */
  const [notice, setNotice] = useState("");
  /** Set when Stop is pressed, so late connection events cannot reopen the take. */
  const stopping = useRef(false);
  const [preview, setPreview] = useState("");
  const [mock, setMock] = useState<boolean>();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const session = useRef<RealtimeSession | null>(null);
  const log = useRef<LoggedEvent[]>([]);
  const mode = useRef<string>("C");
  const slide = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const onTakeRef = useRef(onTake);
  useEffect(() => {
    onTakeRef.current = onTake;
  });

  const startRecording = (media: MediaStream) => {
    if (typeof MediaRecorder === "undefined") return;
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(media);
    rec.ondataavailable = (e) => chunks.push(e.data);
    recorder.current = rec;
    rec.start();
    return chunks;
  };

  const start = useCallback(async (slideIndex: number) => {
    if (session.current && !session.current.isClosed) return;
    slide.current = slideIndex;
    log.current = [];
    stopping.current = false;
    setError(undefined);
    setNotice("");
    setPreview("");
    setPhase("connecting");
    let chunks: Blob[] | undefined;
    const s = new RealtimeSession({
      mode: "auto",
      mint: async (m) => {
        try {
          return await mintRealtimeSecret({ purpose: "presenter", mode: m });
        } catch (e) {
          throw e instanceof ApiError ? new RealtimeError(e.code, e.message) : e;
        }
      },
      createTransport: (secret) => {
        mode.current = secret.mode;
        setMock(secret.mock);
        return secret.mock
          ? new MockRealtime(fixtureFor(undefined, secret.mode))
          : new SignSpeakWebRtc((media) => {
              setStream(media);
              if (media) chunks = startRecording(media);
            });
      },
    });
    s.subscribe((event) => {
      log.current.push(event);
      const { type } = event.event;
      if (stopping.current && (type === "session.waiting" || type === "session.admitted")) return;
      if (type === "session.waiting") {
        setPhase("waiting");
        setQueuePosition((event.event.queue_position as number | null | undefined) ?? null);
      }
      if (type === "session.admitted") {
        setQueuePosition(null);
        if (mode.current === "C") {
          s.startSigning();
          setPhase("signing");
        } else setPhase("ready");
      }
      if (type === "sign_activity_detection.activity" && event.event.state === "signing") {
        setPhase((p) => (p === "ready" ? "signing" : p));
      }
      if (type === "slr.transcript.delta") setPreview(String(event.event.text ?? ""));
      if (type === "local.error" || type === "error") {
        const e = (type === "error" ? event.event.error : event.event) as { code: string; message: string };
        setError({ code: e.code, message: e.message });
      }
      if (type === "local.closed") {
        const rec = recorder.current;
        recorder.current = null;
        const take = collectTake(log.current);
        const id = crypto.randomUUID();
        const finish = (recordingUrl?: string) => {
          if (take.rawText) onTakeRef.current({ id, ...take, slideIndex: slide.current, recordingUrl });
        };
        const admitted = log.current.some((e) => e.event.type === "session.admitted");
        const failed = log.current.some((e) => e.event.type === "error" || e.event.type === "local.error");
        if (!take.rawText && admitted && !failed) {
          setNotice("IRIS did not recognise any signing in that take. Keep your hands and face inside the outline, in good light, and try again.");
        }
        if (rec && rec.state !== "inactive" && chunks) {
          rec.onstop = () => finish(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
          rec.stop();
        } else finish();
        setPhase("idle");
        setPreview("");
      }
    });
    session.current = s;
    await s.connect();
  }, []);

  const stop = useCallback(async () => {
    const s = session.current;
    if (!s || s.isClosed) return;
    stopping.current = true;
    // Not admitted yet: nothing to translate, so end the call at once (it would bill).
    if (!log.current.some((e) => e.event.type === "session.admitted")) {
      setPhase("idle");
      await s.hangUp("user");
      return;
    }
    setPhase("translating");
    const stoppedAt = log.current.at(-1)?.at ?? 0;
    if (mode.current === "C") s.stopSigning();
    // Wait for the last utterance, but never keep a call open for long.
    const started = Date.now();
    await new Promise<void>((resolve) => {
      const check = () => {
        const waited = Date.now() - started;
        if (s.isClosed || takeSettled(log.current, stoppedAt + 1) || (waited > QUIET_GRACE_MS && takeQuiet(log.current)) || waited > SETTLE_TIMEOUT_MS) resolve();
        else setTimeout(check, 200);
      };
      check();
    });
    await s.hangUp("user");
  }, []);

  /** Mock mode: pretend IRIS heard this text. */
  const typed = useCallback((rawText: string, slideIndex: number) => {
    onTakeRef.current({ id: crypto.randomUUID(), rawText, segmentIds: [], confidence: null, slideIndex });
  }, []);

  useEffect(() => () => void session.current?.hangUp("page_closed"), []);

  return { phase, queuePosition, error, notice, preview, mock, stream, start, stop, typed };
}
