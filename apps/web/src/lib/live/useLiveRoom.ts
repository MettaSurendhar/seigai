import { useCallback, useEffect, useRef, useState } from "react";
import type { AudienceMode, HoldMode, Line, Question, RoomState } from "@signstage/shared";
import { passcode } from "../api";
import { createSocket, type SignStageSocket } from "../socket";
import { track } from "../analytics";

const roomKey = (presentationId: string) => `signstage.room.${presentationId}`;
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

/** The presenter's room: lines, questions and controls over Socket.IO. */
export function useLiveRoom(presentationId: string) {
  const [roomCode, setRoomCode] = useState<string>();
  const [state, setState] = useState<RoomState>();
  const [lines, setLines] = useState<Line[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [stats, setStats] = useState({ listeners: 0, handQueueLength: 0 });
  const [sendDelayMs, setSendDelayMs] = useState(1000);
  const [holdMode, setHoldMode] = useState<HoldMode>("queue");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<{ code: string; message: string }>();
  const [pendingMode, setPendingMode] = useState<AudienceMode>();
  const socketRef = useRef<SignStageSocket | null>(null);
  /** A listening choice made before the room finished connecting; sent once joined. */
  const wantedMode = useRef<AudienceMode | null>(null);

  useEffect(() => {
    const socket = createSocket();
    socketRef.current = socket;
    const join = () => {
      const code = sessionStorage.getItem(roomKey(presentationId)) ?? undefined;
      socket.emit("presenter:join", { roomCode: code, presentationId, passcode: passcode.get() ?? undefined }, (res) => {
        if (!res.ok) return setError(res.error);
        setError(undefined);
        sessionStorage.setItem(roomKey(presentationId), res.roomCode);
        setRoomCode(res.roomCode);
        const wanted = wantedMode.current;
        setState(wanted ? { ...res.state, audienceMode: wanted } : res.state);
        if (wanted && wanted !== res.state.audienceMode) socket.emit("room:mode", { mode: wanted });
        setLines(res.lines);
        setQuestions(res.questions);
        setSendDelayMs(res.sendDelayMs);
        setHoldMode(res.holdMode);
        setStats((s) => ({ ...s, listeners: res.listeners }));
      });
    };
    socket.on("connect", () => {
      setConnected(true);
      join();
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("line:update", (line) => setLines((old) => upsert(old, line)));
    socket.on("question:update", (q) => setQuestions((old) => upsert(old, q)));
    socket.on("room:stats", setStats);
    socket.on("room:state", setState);
    socket.on("room:error", setError);
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [presentationId]);

  const actions = {
    sendLine: useCallback((id: string, rawText: string, slideIndex: number, confidence?: number) => {
      socketRef.current?.emit("line:final", { id, rawText, slideIndex, confidence });
    }, []),
    drop: (id: string) => {
      track("drop");
      socketRef.current?.emit("line:drop", { id });
    },
    setHold: (hold: boolean, mode: HoldMode = holdMode) => {
      setHoldMode(mode);
      track("hold", { on: hold });
      // Show it at once; the server confirms with room:state.
      setState((s) => (s ? { ...s, hold } : s));
      socketRef.current?.emit("voice:hold", { hold, mode });
    },
    setDelay: (ms: number) => {
      setSendDelayMs(ms);
      socketRef.current?.emit("delay:set", { sendDelayMs: ms });
    },
    setSlide: (index: number) => socketRef.current?.emit("slide:set", { index }),
    startPresenting: useCallback(() => socketRef.current?.emit("session:start", {}), []),
    end: () => {
      track("live_end", { lines: lines.length });
      socketRef.current?.emit("session:end", {});
      sessionStorage.removeItem(roomKey(presentationId));
    },
    answered: (id: string) => socketRef.current?.emit("question:answered", { id }),
    hide: (id: string) => {
      setQuestions((old) => old.filter((q) => q.id !== id));
      socketRef.current?.emit("question:hide", { id });
    },
    pauseQuestions: (paused: boolean) => socketRef.current?.emit("questions:pause", { paused }),
    clearError: () => setError(undefined),
    setMode: (mode: AudienceMode) => {
      wantedMode.current = mode;
      track("listen_mode", { mode });
      setPendingMode(mode);
      setState((s) => (s ? { ...s, audienceMode: mode } : s));
      if (socketRef.current?.connected) socketRef.current.emit("room:mode", { mode });
    },
    roomQuestion: (questionId: string, text: string, done: boolean) => {
      if (done) track("room_question");
      socketRef.current?.emit(done ? "room-question:done" : "room-question:delta", { questionId, text });
    },
  };

  return { roomCode, state, pendingMode, lines, questions, stats, sendDelayMs, holdMode, connected, error, socket: socketRef, ...actions };
}
