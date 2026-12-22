import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";
import { ThemeToggle } from "../ui/ThemeToggle";

type Props = {
  title: string;
  hold: boolean;
  liveSince?: number;
  output: React.ReactNode;
  onHold: () => void;
  onSettings: () => void;
};

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export function ConsoleTopBar({ title, hold, liveSince, output, onHold, onSettings }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-5">
        <Link to="/" className="btn btn-ghost btn-icon" aria-label="Back to talks"><Icon name="arrow-l" /></Link>
        <h1 className="max-w-[28vw] truncate text-[17px] font-bold sm:max-w-[40vw]">{title}</h1>
        <span role="status" className={`badge ${hold ? "badge-hold" : "badge-live"}`}>
          <span className="pulse" />{hold ? "On hold" : "Live"}
        </span>
        {liveSince && <span className="text-muted tabular-nums max-sm:hidden" aria-label="Time on air">{clock(now - liveSince)}</span>}
        <span className="h-6 w-px bg-line max-md:hidden" />
        <div className="max-md:order-last max-md:w-full">{output}</div>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <span className="max-sm:hidden"><ThemeToggle /></span>
          <button type="button" onClick={onHold} aria-pressed={hold}
            className={`btn h-[46px] px-4 font-extrabold sm:min-w-[200px] ${hold ? "border-hold-line text-[#1f1300]" : "border-plum-5 bg-plum-3 text-heading"}`}
            style={hold ? { background: "var(--hold-line)" } : undefined}>
            <Icon name={hold ? "play" : "pause"} />
            <span className="max-sm:sr-only">{hold ? "Resume voice" : "Hold voice"}</span>
            <span className="kbd max-sm:hidden">H</span>
          </button>
          <button type="button" className="btn btn-icon" aria-label="Session settings" aria-haspopup="dialog" onClick={onSettings}><Icon name="sliders" /></button>
        </div>
      </div>
    </header>
  );
}
