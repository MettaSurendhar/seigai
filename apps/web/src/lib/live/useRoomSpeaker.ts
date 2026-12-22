import { useEffect, useMemo, useState, type RefObject } from "react";
import { AudioPlayer, type PlayerState } from "../audioPlayer";
import type { SignStageSocket } from "../socket";
import { chimeUrl } from "./sound";

/**
 * Room speakers mode: this device plays the voice (the server sends voice:play to the
 * presenter too). Output device and a test chime use the same audio element.
 */
export function useRoomSpeaker(socketRef: RefObject<SignStageSocket | null>, enabled: boolean, rate: number) {
  const [state, setState] = useState<PlayerState>({ backlog: 0, blocked: false });
  const [player] = useState(() => new AudioPlayer(setState));
  const [output, setOutputId] = useState("default");
  const [outputSupported, setOutputSupported] = useState(true);
  const [testing, setTesting] = useState(false);
  const chime = useMemo(() => chimeUrl(), []);

  useEffect(() => {
    player.setRate(rate);
  }, [player, rate]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !enabled) return;
    const play = (p: { lineId: string; audioUrl?: string }) => p.audioUrl && player.enqueue(p.lineId, p.audioUrl);
    const stop = () => player.stop();
    socket.on("voice:play", play);
    socket.on("voice:stop", stop);
    return () => {
      socket.off("voice:play", play);
      socket.off("voice:stop", stop);
      player.stop();
    };
  }, [socketRef, enabled, player]);

  return {
    element: player.element,
    playing: Boolean(state.playingLineId) || testing,
    blocked: state.blocked,
    output,
    outputSupported,
    setOutput: async (id: string) => {
      setOutputId(id);
      setOutputSupported(await player.setOutput(id).catch(() => false));
    },
    /** Also unlocks audio: call from a click. */
    test: async () => {
      setTesting(true);
      try {
        await player.playClip(chime);
        await new Promise((r) => setTimeout(r, 1300));
      } finally {
        setTesting(false);
      }
    },
    unlock: () => player.unlock(),
  };
}
