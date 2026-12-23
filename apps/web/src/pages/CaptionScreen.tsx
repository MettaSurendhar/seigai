import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Icon } from "../components/ui/Icon";
import { QrCode } from "../components/ui/QrCode";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { useAudienceRoom } from "../lib/useAudienceRoom";
import { useTitle } from "../lib/useTitle";
import { useWakeLock } from "../lib/wakeLock";

/** Projector view for room speakers mode: slide and large captions, no sound. */
export function CaptionScreen() {
  const roomCode = (useParams().roomCode ?? "").toUpperCase();
  const room = useAudienceRoom(roomCode);
  const [missing, setMissing] = useState<string>();
  useTitle(room.state ? `Captions: ${room.state.title}` : "Caption screen");
  useWakeLock(room.phase === "joined");
  const { join } = room;
  useEffect(() => {
    // Deferred so a development double-mount joins only once, after the final mount.
    const timer = setTimeout(() => void join("Caption screen", true, true), 0);
    return () => clearTimeout(timer);
  }, [join]);

  const s = room.state;
  const recent = room.captions.slice(-3);
  const link = `${location.origin}/r/${roomCode}`;
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr_auto]" style={{ background: "radial-gradient(1200px 500px at 70% 120%, var(--p3), transparent 70%), var(--bg)" }}>
      <header className="flex items-center gap-3.5 px-6 py-5 sm:px-12">
        <span className="logo-mark"><Icon name="sign" /></span>
        <h1 className="truncate text-[22px] font-bold">{s?.title ?? "Connecting…"}</h1>
        {s && (() => {
          const [label, style] = s.status === "ended" ? ["Ended", ""] : !s.presenting ? ["Starting soon", ""] : s.hold ? ["Paused", "badge-hold"] : ["Live", "badge-live"];
          return <span role="status" className={`badge ${style}`}>{style === "badge-live" && <span className="pulse" />}{label}</span>;
        })()}
        <span className="ml-auto"><ThemeToggle /></span>
      </header>
      <main id="main" className="grid items-center gap-8 px-6 sm:px-12 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
        {room.slide?.url && missing !== room.slide.url ? (
          <img src={room.slide.url} alt={`Slide ${room.slide.index + 1}`} className="card aspect-video w-full object-contain" onError={() => setMissing(room.slide?.url)} />
        ) : (
          <div className="max-lg:hidden" />
        )}
        <div aria-live="polite" className="grid gap-6 text-[clamp(30px,3.4vw,52px)] leading-tight">
          {room.error && <p role="alert" className="text-2xl text-danger">{room.error}</p>}
          {recent.length === 0 && !room.error && <p className="text-muted">Captions appear here when the presenter starts.</p>}
          {recent.map((c, i) => <p key={c.lineId} className={i === recent.length - 1 ? "border-l-4 border-plum-9 pl-5 font-bold text-heading" : "text-[0.72em] text-muted"}>{c.text}</p>)}
        </div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 text-lg text-muted sm:px-12">
        <span>The presenter is signing. You hear their voice through the room speakers.</span>
        <span className="flex items-center gap-3">Follow on your phone<QrCode text={link} className="w-20 p-1" /></span>
      </footer>
    </div>
  );
}
