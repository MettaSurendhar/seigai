import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { RealtimeMode } from "@signstage/shared";
import { fixtureFor } from "../../mock/fixtures";
import { ApiError, mintRealtimeSecret } from "../api";
import { MockRealtime } from "../mockRealtime";
import { SignSpeakWebRtc } from "../signspeakRealtime";
import { RealtimeError, type LoggedEvent } from "./events";
import { RealtimeSession } from "./session";
import { initialRealtimeState, reduceRealtime } from "./state";

const MAX_LOG = 2000;

type Options = {
  mode: RealtimeMode | "auto";
  /** Mock mode only: which recorded log to replay. */
  fixtureName?: string;
  onStream?: (stream: MediaStream | null) => void;
};

/** Runs one RealtimeSession at a time and keeps its state and event log for the UI. */
export function useRealtime() {
  const sessionRef = useRef<RealtimeSession | null>(null);
  const [state, dispatch] = useReducer(reduceRealtime, initialRealtimeState);
  const [log, setLog] = useState<LoggedEvent[]>([]);

  const connect = useCallback(async ({ mode, fixtureName, onStream }: Options) => {
    if (sessionRef.current && !sessionRef.current.isClosed) return;
    setLog([]);
    const session = new RealtimeSession({
      mode,
      mint: async (m) => {
        try {
          return await mintRealtimeSecret({ purpose: "presenter", mode: m });
        } catch (error) {
          if (error instanceof ApiError) throw new RealtimeError(error.code, error.message);
          throw error;
        }
      },
      createTransport: (secret) =>
        secret.mock
          ? new MockRealtime(fixtureFor(fixtureName, secret.mode))
          : new SignSpeakWebRtc(onStream),
    });
    session.subscribe((event) => {
      dispatch(event);
      setLog((old) => [...old.slice(-(MAX_LOG - 1)), event]);
    });
    sessionRef.current = session;
    await session.connect();
  }, []);

  // Never leave a call running when the page goes away.
  useEffect(() => () => void sessionRef.current?.hangUp("page_closed"), []);

  return {
    state,
    log,
    connect,
    startSigning: () => sessionRef.current?.startSigning(),
    stopSigning: () => sessionRef.current?.stopSigning(),
    hangUp: () => sessionRef.current?.hangUp("user"),
  };
}
