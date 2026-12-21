import { useState } from "react";
import { useParams } from "react-router-dom";
import { AskBar } from "../components/audience/AskBar";
import { CaptionList } from "../components/audience/CaptionList";
import { JoinForm } from "../components/audience/JoinForm";
import { useAudienceRoom } from "../lib/useAudienceRoom";
import { useTitle } from "../lib/useTitle";
import { useWakeLock } from "../lib/wakeLock";

const statusOf = (s: ReturnType<typeof useAudienceRoom>) => {
  if (!s.connected) return { text: "Reconnecting…", tone: "amber" };
  if (!s.state) return { text: "Connecting…", tone: "amber" };
  if (s.state.status === "ended") return { text: "The talk has ended", tone: "stone" };
  if (!s.state.presenterOnline) return { text: "Waiting for presenter", tone: "amber" };
  if (s.state.hold) return { text: "Paused by presenter", tone: "amber" };
  return { text: "● Live", tone: "green" };
};

export function Audience() {
  const roomCode = (useParams().roomCode ?? "").toUpperCase();
  const room = useAudienceRoom(roomCode);
  useTitle(room.state?.title ?? "Join the talk");
  const [captionsOn, setCaptionsOn] = useState(true);
  const [textSize, setTextSize] = useState(26);
  const [volume, setVolume] = useState(1);
  const [roomDevice, setRoomDevice] = useState(false);
  useWakeLock(roomDevice && room.phase === "joined");

  if (room.phase !== "joined") {
    return (
      <JoinForm
        roomCode={roomCode}
        joining={room.phase === "joining"}
        error={room.error}
        onJoin={(nickname, device) => {
          setRoomDevice(device);
          void room.join(nickname, device);
        }}
      />
    );
  }

  const status = statusOf(room);
  const toneClass = {
    green: "border-green-800 text-green-900 dark:border-green-300 dark:text-green-200",
    amber: "border-amber-700 text-amber-900 dark:border-amber-300 dark:text-amber-200",
    stone: "border-stone-500",
  }[status.tone];

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-40">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold">{room.state?.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className={`rounded-full border-2 px-3 py-1 font-semibold ${toneClass}`}>{status.text}</span>
          {room.player.playingLineId && (
            <span className="flex items-center gap-2 font-semibold">
              <span aria-hidden="true" className="inline-block size-3 animate-pulse rounded-full bg-blue-700 motion-reduce:animate-none dark:bg-blue-300" />
              Now speaking
            </span>
          )}
        </div>
        {room.player.blocked && (
          <button type="button" className="btn btn-primary w-full" onClick={() => void room.unlock()}>
            Tap to turn on sound
          </button>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <span className="font-semibold">Volume</span>
            <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => {
              setVolume(Number(e.target.value));
              room.setVolume(Number(e.target.value));
            }} />
          </label>
          <label className="flex min-h-10 items-center gap-2">
            <input type="checkbox" checked={captionsOn} onChange={(e) => setCaptionsOn(e.target.checked)} className="size-5" />
            Captions
          </label>
          <div className="flex gap-2" role="group" aria-label="Text size">
            <button type="button" className="btn min-h-10 px-3" onClick={() => setTextSize((s) => Math.max(18, s - 4))} aria-label="Smaller text">A−</button>
            <button type="button" className="btn min-h-10 px-3" onClick={() => setTextSize((s) => Math.min(48, s + 4))} aria-label="Larger text">A+</button>
          </div>
          <label className="flex min-h-10 items-center gap-2">
            <input type="checkbox" checked={roomDevice} onChange={(e) => setRoomDevice(e.target.checked)} className="size-5" />
            Room speaker (keep screen on)
          </label>
        </div>
      </header>
      {room.slide?.url && (
        <img src={room.slide.url} alt={`Current slide, ${room.slide.index + 1}`} className="w-full rounded-lg border-2 border-stone-300 dark:border-stone-700" onError={(e) => (e.currentTarget.hidden = true)} onLoad={(e) => (e.currentTarget.hidden = false)} />
      )}
      {captionsOn && <CaptionList captions={room.captions} playingLineId={room.player.playingLineId} textSize={textSize} />}
      {room.state?.status === "live" && <AskBar socket={room.socket} state={room.state} roomCode={roomCode} />}
    </div>
  );
}
