import { useState } from "react";
import { useParams } from "react-router-dom";
import { AskBar } from "../components/audience/AskBar";
import { CaptionList } from "../components/audience/CaptionList";
import { JoinForm } from "../components/audience/JoinForm";
import { Icon } from "../components/ui/Icon";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { useAudienceRoom } from "../lib/useAudienceRoom";
import { useTitle } from "../lib/useTitle";
import { useWakeLock } from "../lib/wakeLock";

export function Audience() {
  const roomCode = (useParams().roomCode ?? "").toUpperCase();
  const room = useAudienceRoom(roomCode);
  const [textSize, setTextSize] = useState(25);
  const [volume, setVolume] = useState(1);
  const [awake, setAwake] = useState(false);
  const [panel, setPanel] = useState(false);
  const [noSlideImage, setNoSlideImage] = useState<string>();
  useTitle(room.state?.title ?? "Join the talk");
  useWakeLock(awake && room.phase === "joined");

  if (room.phase !== "joined") {
    return <JoinForm roomCode={roomCode} joining={room.phase === "joining"} error={room.error} onJoin={(name) => void room.join(name, false)} />;
  }

  const s = room.state;
  const roomSpeakers = s?.audienceMode === "room";
  const status = !room.connected ? ["Reconnecting…", "badge-hold"] : !s ? ["Connecting…", ""] : s.status === "ended" ? ["Ended", ""] : !s.presenterOnline ? ["Waiting for presenter", ""] : !s.presenting ? ["Starting soon", ""] : s.hold ? ["Paused", "badge-hold"] : ["Live", "badge-live"];

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <header className="flex items-center gap-2.5 border-b border-line bg-plum-2 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3">
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">{s?.title}</h1>
        <span role="status" className={`badge ${status[1]}`}>{status[1] === "badge-live" && <span className="pulse" />}{status[0]}</span>
        <button type="button" className="btn btn-icon" aria-label="Display and sound" aria-expanded={panel} onClick={() => setPanel(!panel)}><Icon name="type" /></button>
        <ThemeToggle className="btn btn-icon" />
      </header>
      {panel && (
        <div className="grid gap-3 border-b border-line bg-surface px-4 py-3">
          <div className="flex items-center gap-3"><span className="w-20 font-bold">Text</span>
            <button type="button" className="btn btn-sm" aria-label="Smaller text" onClick={() => setTextSize((x) => Math.max(18, x - 3))}>A−</button>
            <button type="button" className="btn btn-sm" aria-label="Larger text" onClick={() => setTextSize((x) => Math.min(48, x + 3))}>A+</button></div>
          {!roomSpeakers && (
            <label className="flex items-center gap-3"><span className="w-20 font-bold">Volume</span>
              <input type="range" min={0} max={1} step={0.05} value={volume} className="flex-1 accent-plum-9" onChange={(e) => { setVolume(Number(e.target.value)); room.setVolume(Number(e.target.value)); }} /></label>
          )}
          <label className="flex items-center gap-3"><span className="flex-1 font-bold">Keep screen on</span>
            <button type="button" role="switch" aria-checked={awake} aria-label="Keep screen on" className="switch" onClick={() => setAwake(!awake)} /></label>
        </div>
      )}
      {room.slide?.url && noSlideImage !== room.slide.url && (
        <div className="mx-3.5 mt-3 flex items-center gap-3 rounded-xl border border-plum-5 bg-surface p-2 text-sm">
          <img src={room.slide.url} alt="" className="aspect-video w-20 rounded-md object-cover" onError={() => setNoSlideImage(room.slide?.url)} />
          <b>Slide {room.slide.index + 1}</b>
        </div>
      )}
      <CaptionList captions={room.captions} playingLineId={room.player.playingLineId} textSize={textSize} />
      {room.player.blocked && !roomSpeakers && <button type="button" className="btn btn-primary mx-4 mb-2" onClick={() => void room.unlock()}><Icon name="vol" />Tap to turn on sound</button>}
      <p className="mx-4 mb-2 flex items-center gap-2 rounded-xl bg-plum-3 px-3 py-2.5 text-sm text-plum-11">
        <Icon name={roomSpeakers ? "speaker" : "headphones"} />{roomSpeakers ? "Captions only. The voice plays through the room speakers." : "Sound is on. Use earbuds so others are not disturbed."}
      </p>
      {s?.status === "live" && <AskBar socket={room.socket} state={s} roomCode={roomCode} />}
    </div>
  );
}
