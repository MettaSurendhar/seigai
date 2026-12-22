import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ApiError, mintRealtimeSecret } from "../api";
import { RealtimeError } from "../realtime/events";
import { RealtimeSession } from "../realtime/session";
import { SignSpeakWebRtc } from "../signspeakRealtime";
import type { SignStageSocket } from "../socket";
import { AskText } from "./askText";
import { WebSpeech, webSpeechAvailable } from "./webSpeech";
import { track } from "../analytics";

export type AskPhase = "idle" | "raised" | "connecting" | "ready" | "talking" | "sending" | "sent";
/** How the question is captured: Sign-Speak ASR, browser captions, typing, or the mock. */
export type AskMethod = "signspeak" | "webspeech" | "typed" | "mock";

const MAX_SECONDS = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One audience member's question: raise hand, wait for the turn, talk, send. */
export function useAsk(socketRef: RefObject<SignStageSocket | null>, roomCode: string) {
  const [phase, setPhase] = useState<AskPhase>("idle");
  const [method, setMethod] = useState<AskMethod>("signspeak");
  const [position, setPosition] = useState<number>();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const session = useRef<RealtimeSession | null>(null);
  const webSpeech = useRef<WebSpeech | null>(null);
  const builder = useRef(new AskText());
  const questionId = useRef("");
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const sendRef = useRef<() => Promise<void>>(async () => undefined);

  const socket = () => socketRef.current;
  const live = (next: string) => {
    setText(next);
    socket()?.emit("question:delta", { questionId: questionId.current, text: next });
  };

  const stopCapture = async () => {
    clearInterval(timer.current);
    webSpeech.current?.stop();
    webSpeech.current = null;
    await session.current?.hangUp("user");
    session.current = null;
  };

  const fallback = (message: string) => {
    setError(message);
    setMethod(webSpeechAvailable() ? "webspeech" : "typed");
    setPhase("ready");
  };

  const onGranted = useCallback(async () => {
    questionId.current = crypto.randomUUID();
    builder.current = new AskText();
    setText("");
    setError("");
    setPhase("connecting");
    setSecondsLeft(MAX_SECONDS);
    const started = Date.now();
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      const left = MAX_SECONDS - Math.floor((Date.now() - started) / 1000);
      setSecondsLeft(Math.max(0, left));
      if (left <= 0) void sendRef.current();
    }, 500);

    const s = new RealtimeSession({
      mode: "C",
      mint: async () => {
        try {
          return await mintRealtimeSecret({ purpose: "question", roomCode, socketId: socket()?.id });
        } catch (e) {
          throw e instanceof ApiError ? new RealtimeError(e.code, e.message) : e;
        }
      },
      createTransport: (secret) => {
        if (secret.mock) throw new RealtimeError("mock", "mock");
        return new SignSpeakWebRtc(undefined, "asr");
      },
    });
    s.subscribe(({ event }) => {
      if (event.type === "session.admitted") {
        s.sendEvent("asr.mute");
        setMethod("signspeak");
        setPhase("ready");
      } else if (event.type === "asr.transcript.delta") live(builder.current.delta(String(event.item_id), String(event.text)));
      else if (event.type === "asr.transcript.done") live(builder.current.finish(String(event.item_id), String(event.text)));
      else if (event.type === "local.error") {
        const code = String(event.code);
        if (code === "mock") {
          setMethod("mock");
          setPhase("ready");
        } else if (code === "mic_blocked") {
          setError(String(event.message));
          setMethod("typed");
          setPhase("ready");
        } else fallback("Live captions are busy, so this device will caption your question instead.");
      }
    });
    session.current = s;
    await s.connect();
  }, [roomCode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = socket();
    if (!s) return;
    const granted = () => void onGranted();
    const place = ({ position: p }: { position: number }) => setPosition(p);
    const revoked = () => {
      void stopCapture();
      setPhase("idle");
      setError("The presenter ended your turn.");
    };
    s.on("hand:granted", granted);
    s.on("hand:position", place);
    s.on("hand:revoked", revoked);
    return () => {
      s.off("hand:granted", granted);
      s.off("hand:position", place);
      s.off("hand:revoked", revoked);
    };
  }, [socketRef, onGranted]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => void stopCapture(), []);

  const send = async (typed?: string) => {
    if (phase === "sending" || phase === "sent" || phase === "idle") return;
    setPhase("sending");
    clearInterval(timer.current);
    let final = builder.current.text;
    if (method === "mock" || method === "typed") {
      const words = (typed ?? "").trim().split(/\s+/).filter(Boolean);
      // The mock streams the typed sentence word by word, like live captions.
      if (method === "mock") {
        for (let i = 1; i <= words.length; i++) {
          live(words.slice(0, i).join(" "));
          await sleep(120);
        }
      }
      final = words.join(" ");
    } else if (method === "signspeak") {
      session.current?.sendEvent("asr.mute");
      await sleep(1200); // let the last words arrive
      final = builder.current.text;
    }
    await stopCapture();
    socket()?.emit("question:done", { questionId: questionId.current, text: final });
    track("question_sent", { method });
    setText(final);
    setPhase("sent");
    setTimeout(() => setPhase((p) => (p === "sent" ? "idle" : p)), 4000);
  };
  useEffect(() => {
    sendRef.current = () => send();
  });

  return {
    phase,
    method,
    position,
    text,
    error,
    secondsLeft,
    raise: () => {
      setError("");
      setPosition(undefined);
      setPhase("raised");
      track("raise_hand");
      socket()?.emit("hand:raise", {});
    },
    lower: () => {
      setPhase("idle");
      socket()?.emit("hand:lower", {});
    },
    cancel: async () => {
      await stopCapture();
      setPhase("idle");
      socket()?.emit("hand:lower", {});
    },
    talkStart: () => {
      if (method === "signspeak") session.current?.sendEvent("asr.unmute");
      if (method === "webspeech" && !webSpeech.current) {
        const w = new WebSpeech();
        webSpeech.current = w;
        w.start((t) => live(builder.current.replace(t)), (m) => {
          setError(m);
          setMethod("typed");
        });
      }
      setPhase("talking");
    },
    talkEnd: () => {
      if (method === "signspeak") session.current?.sendEvent("asr.mute");
      setPhase("ready");
    },
    send,
  };
}
