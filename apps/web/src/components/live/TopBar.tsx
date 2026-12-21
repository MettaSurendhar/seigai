import type { HoldMode } from "@signstage/shared";

type Props = {
  title: string;
  roomCode?: string;
  listeners: number;
  connected: boolean;
  delaySeconds?: number;
  usageSeconds: number;
  hold: boolean;
  holdMode: HoldMode;
  sendDelayMs: number;
  onRoom: () => void;
  onHold: () => void;
  onHoldMode: (mode: HoldMode) => void;
  onDelay: (ms: number) => void;
  onEnd: () => void;
  onShortcuts: () => void;
};

const select = "min-h-10 rounded-lg border-2 border-stone-500 bg-white px-2 dark:bg-stone-900";

export function TopBar(p: Props) {
  return (
    <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b-2 border-stone-300 pb-3 dark:border-stone-700">
      <h1 className="text-2xl font-bold">{p.title}</h1>
      <button type="button" className="btn" onClick={p.onRoom} disabled={!p.roomCode}>
        Room <span className="ml-2 font-mono text-xl tracking-widest">{p.roomCode ?? "…"}</span>
      </button>
      <span>{p.connected ? `👥 ${p.listeners} listening` : "⚠ Server connection lost"}</span>
      <span>Delay {p.delaySeconds === undefined ? "–" : `${p.delaySeconds.toFixed(1)} s`}</span>
      <span>Used {Math.round(p.usageSeconds)} s</span>
      <label className="flex items-center gap-2">
        Send delay
        <select className={select} value={p.sendDelayMs} onChange={(e) => p.onDelay(Number(e.target.value))}>
          {[0, 500, 1000, 1500, 2000, 3000].map((ms) => (
            <option key={ms} value={ms}>{ms / 1000} s</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        On hold
        <select className={select} value={p.holdMode} onChange={(e) => p.onHoldMode(e.target.value as HoldMode)}>
          <option value="queue">keep new lines</option>
          <option value="drop">drop new lines</option>
        </select>
      </label>
      <div className="ml-auto flex gap-2">
        <button type="button" className="btn" onClick={p.onShortcuts} aria-label="Keyboard shortcuts">?</button>
        <button
          type="button"
          aria-pressed={p.hold}
          onClick={p.onHold}
          className={`btn min-w-48 ${p.hold ? "border-amber-700 bg-amber-300 text-stone-950 hover:bg-amber-200" : "btn-primary"}`}
        >
          {p.hold ? "⏸ Voice on hold (H)" : "Hold voice (H)"}
        </button>
        <button type="button" className="btn" onClick={p.onEnd}>End session</button>
      </div>
    </header>
  );
}
