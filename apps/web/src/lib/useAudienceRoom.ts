import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomState } from "@signstage/shared";
import { AudioPlayer, type PlayerState } from "./audioPlayer";
import { createSocket, type SignStageSocket } from "./socket";
import { setUsageRole, track } from "./analytics";

export type Caption = { lineId: string; text: string };
type Phase = "join" | "joining" | "joined";

const MAX_CAPTIONS = 200;

/** An audience member's connection: join, play the voice, keep captions and slide in sync. */
export function useAudienceRoom(roomCode: string) {
  const [phase, setPhase] = useState<Phase>("join");
  const [error, setError] = useState("");
  const [state, setState] = useState<RoomState>();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [slide, setSlide] = useState<{ index: number; url?: string }>();
  const [player, setPlayer] = useState<PlayerState>({ backlog: 0, blocked: false });
  const [connected, setConnected] = useState(true);
  const socketRef = useRef<SignStageSocket | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const joinInfo = useRef<{ nickname?: string; roomDevice: boolean }>({ roomDevice: false });
  const onState = useRef<((s: RoomState) => void) | null>(null);
  const joinTracked = useRef(false);

  const addCaption = (c: Caption) =>
    setCaptions((old) => (old.some((o) => o.lineId === c.lineId) ? old : [...old.slice(-(MAX_CAPTIONS - 1)), c]));

  const sendJoin = useCallback(
    (socket: SignStageSocket) =>
      new Promise<boolean>((resolve) => {
        socket.emit("audience:join", { roomCode, ...joinInfo.current }, (res) => {
          if (!res.ok) {
            setError(res.error.message);
            resolve(false);
            return;
          }
          setState(res.state);
          onState.current?.(res.state);
          if (!joinTracked.current) {
            joinTracked.current = true;
            setUsageRole("audience");
            track(joinInfo.current.nickname === "Caption screen" ? "caption_screen_open" : "audience_join", { mode: res.state.audienceMode });
          }
          if (playerRef.current) playerRef.current.rate = res.state.rate;
          setSlide({ index: res.state.slideIndex, url: `/api/rooms/${res.roomCode}/slides/${res.state.slideIndex}` });
          // After a reconnect, show what was missed as captions; never replay old audio.
          setCaptions((old) => {
            const known = new Set(old.map((c) => c.lineId));
            return [...old, ...res.captions.filter((c) => !known.has(c.lineId))].slice(-MAX_CAPTIONS);
          });
          resolve(true);
        });
      }),
    [roomCode],
  );

  /** Call from the Join tap: it also unlocks audio. */
  const join = useCallback(
    async (nickname: string, roomDevice: boolean, silent = false) => {
      setError("");
      setPhase("joining");
      joinInfo.current = { nickname: nickname.trim() || undefined, roomDevice };
      const audio = new AudioPlayer(setPlayer);
      playerRef.current = audio;
      if (!silent) await audio.unlock();
      if (roomDevice) audio.setVolume(1);

      const socket = socketRef.current ?? createSocket();
      socketRef.current = socket;
      socket.removeAllListeners();
      let roomSpeakers = false;
      socket.on("voice:play", (p) => {
        // Room speakers mode: the presenter's device plays; phones show captions only.
        if (!silent && !roomSpeakers && p.audioUrl) audio.enqueue(p.lineId, p.audioUrl);
      });
      socket.on("caption", addCaption);
      socket.on("voice:stop", () => audio.stop());
      socket.on("room:state", (s) => {
        setState(s);
        roomSpeakers = s.audienceMode === "room";
        if (roomSpeakers) audio.stop();
        audio.rate = s.rate;
        if (s.status === "ended") audio.stop();
      });
      socket.on("slide:changed", (s) => setSlide({ index: s.index, url: s.imageUrl }));
      socket.on("disconnect", () => setConnected(false));
      onState.current = (s) => {
        roomSpeakers = s.audienceMode === "room";
      };
      let first = true;
      socket.on("connect", () => {
        setConnected(true);
        if (!first) void sendJoin(socket);
      });
      if (!socket.connected) await new Promise<void>((r) => socket.once("connect", () => r()));
      first = false;
      setConnected(true);
      if (await sendJoin(socket)) setPhase("joined");
      else {
        setPhase("join");
        socket.disconnect();
        socketRef.current = null;
      }
    },
    [sendJoin],
  );

  useEffect(
    () => () => {
      playerRef.current?.stop();
      socketRef.current?.disconnect();
      socketRef.current = null;
    },
    [],
  );

  return {
    phase,
    error,
    state,
    captions,
    slide,
    player,
    connected,
    join,
    socket: socketRef,
    setVolume: (v: number) => playerRef.current?.setVolume(v),
    unlock: () => playerRef.current?.unlock(),
  };
}
