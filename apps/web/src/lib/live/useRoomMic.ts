import { useCallback, useEffect, useRef, useState } from "react";
import { AskText } from "../ask/askText";
import { WebSpeech, webSpeechAvailable } from "../ask/webSpeech";
import { ApiError, mintRealtimeSecret } from "../api";
import { RealtimeError } from "../realtime/events";
import { RealtimeSession } from "../realtime/session";
import { SignSpeakWebRtc } from "../signspeakRealtime";

type Send = (questionId: string, text: string, done: boolean) => void;
export type RoomMicState = "off" | "connecting" | "listening" | "typing";

/** Room speakers mode: this device's microphone captions a question asked out loud. */
export function useRoomMic(roomCode: string | undefined, send: Send) {
  const [state, setState] = useState<RoomMicState>("off");
  const [error, setError] = useState("");
  const session = useRef<RealtimeSession | null>(null);
  const speech = useRef<WebSpeech | null>(null);
  const builder = useRef(new AskText());
  const id = useRef("");

  const stopAll = async () => {
    speech.current?.stop();
    speech.current = null;
    await session.current?.hangUp("user");
    session.current = null;
  };

  const fallback = useCallback(() => {
    if (webSpeechAvailable()) {
      const w = new WebSpeech();
      speech.current = w;
      w.start((t) => send(id.current, builder.current.replace(t), false), (m) => setError(m));
      setState("listening");
    } else setState("typing");
  }, [send]);

  const start = useCallback(async () => {
    if (!roomCode) return;
    id.current = crypto.randomUUID();
    builder.current = new AskText();
    setError("");
    setState("connecting");
    const s = new RealtimeSession({
      mode: "C",
      mint: async () => {
        try {
          return await mintRealtimeSecret({ purpose: "question", roomCode });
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
        s.sendEvent("asr.unmute");
        setState("listening");
      } else if (event.type === "asr.transcript.delta") send(id.current, builder.current.delta(String(event.item_id), String(event.text)), false);
      else if (event.type === "asr.transcript.done") send(id.current, builder.current.finish(String(event.item_id), String(event.text)), false);
      else if (event.type === "local.error") {
        if (event.code === "mock") setState("typing");
        else {
          setError(String(event.message));
          fallback();
        }
      }
    });
    session.current = s;
    await s.connect();
  }, [roomCode, send, fallback]);

  const finish = useCallback(async (typed?: string) => {
    if (typed !== undefined) builder.current.replace(typed);
    await stopAll();
    if (builder.current.text) send(id.current, builder.current.text, true);
    setState("off");
  }, [send]);

  useEffect(() => () => void stopAll(), []);

  return { state, error, start, finish, cancel: async () => { await stopAll(); setState("off"); } };
}
