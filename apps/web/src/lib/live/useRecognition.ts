import { useCallback, useEffect, useRef, useState } from "react";
import { fixtureFor } from "../../mock/fixtures";
import { ApiError, mintRealtimeSecret } from "../api";
import { MockRealtime } from "../mockRealtime";
import { RealtimeError } from "../realtime/events";
import { SegmentTracker, type FinalLine } from "../realtime/segmentTracker";
import { RealtimeSession } from "../realtime/session";
import { SignSpeakWebRtc } from "../signspeakRealtime";

export type RecognitionPhase = "off" | "connecting" | "waiting" | "live" | "reconnecting" | "ended";

/** Session endings worth one automatic new call (docs/04 §8). */
const RECOVERABLE = new Set(["expired", "worker_error", "connection_failed"]);

/** Live sign recognition: one call at a time, phrases sent once, one automatic reconnect. */
export function useRecognition(onLine: (line: FinalLine) => void) {
  const [phase, setPhase] = useState<RecognitionPhase>("off");
  const [mode, setMode] = useState<string>();
  const [mock, setMock] = useState<boolean>();
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [signing, setSigning] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [usageSeconds, setUsageSeconds] = useState(0);
  const [preview, setPreview] = useState("");
  const [endedReason, setEndedReason] = useState<string>();
  const [error, setError] = useState<{ code: string; message: string }>();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const session = useRef<RealtimeSession | null>(null);
  const onLineRef = useRef(onLine);
  const trackerRef = useRef<SegmentTracker | null>(null);
  const connectRef = useRef<(isReconnect: boolean) => Promise<void>>(async () => undefined);
  const tracker = () => (trackerRef.current ??= new SegmentTracker((line) => onLineRef.current(line)));
  const reconnected = useRef(false);
  const usageBase = useRef(0);
  useEffect(() => {
    onLineRef.current = onLine;
  });

  const connect = useCallback(async (isReconnect: boolean): Promise<void> => {
    if (session.current && !session.current.isClosed) return;
    if (!isReconnect) {
      reconnected.current = false;
      setError(undefined);
    }
    tracker().reset();
    setEndedReason(undefined);
    setPhase(isReconnect ? "reconnecting" : "connecting");
    let reason: string | undefined;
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
        setMode(secret.mode);
        setMock(secret.mock);
        return secret.mock ? new MockRealtime(fixtureFor(undefined, secret.mode)) : new SignSpeakWebRtc(setStream);
      },
    });
    s.subscribe(({ event }) => {
      tracker().handle(event);
      setPreview(tracker().preview);
      switch (event.type) {
        case "session.waiting":
          setPhase("waiting");
          setQueuePosition((event.queue_position as number | null | undefined) ?? null);
          break;
        case "session.admitted":
          setPhase("live");
          setQueuePosition(null);
          break;
        case "sign_activity_detection.activity":
          setSigning(event.state === "signing");
          break;
        case "slr.started":
          setRecognizing(true);
          break;
        case "slr.stopped":
          setRecognizing(false);
          break;
        case "usage.update":
          setUsageSeconds(usageBase.current + Number((event.usage as { input_seconds?: number })?.input_seconds ?? 0));
          break;
        case "session.ended":
          reason ??= String(event.reason);
          break;
        case "error": {
          const e = event.error as { code: string; message: string };
          if (event.fatal) reason ??= e.code;
          setError(e);
          break;
        }
        case "local.error":
          reason ??= String(event.code);
          setError({ code: String(event.code), message: String(event.message) });
          break;
        case "local.hangup":
          reason ??= event.reason === "user" ? "hung_up" : String(event.reason);
          break;
        case "local.closed": {
          setSigning(false);
          setRecognizing(false);
          setPreview("");
          usageBase.current = 0;
          setEndedReason(reason);
          if (reason && RECOVERABLE.has(reason) && !reconnected.current) {
            reconnected.current = true;
            void connectRef.current(true);
          } else setPhase("ended");
          break;
        }
      }
    });
    session.current = s;
    await s.connect();
  }, []);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);
  useEffect(() => () => void session.current?.hangUp("page_closed"), []);

  return {
    phase,
    mode,
    mock,
    queuePosition,
    signing,
    recognizing,
    usageSeconds,
    preview,
    endedReason,
    error,
    stream,
    // Minutes or today's visitor sessions are used up: starting again cannot work.
    quotaOut: ["quota_exceeded", "daily_limit"].includes(endedReason ?? "") || ["quota_exceeded", "daily_limit"].includes(error?.code ?? ""),
    start: () => connect(false),
    stop: () => session.current?.hangUp("user"),
    startSigning: () => session.current?.startSigning(),
    stopSigning: () => session.current?.stopSigning(),
  };
}
