import type { RealtimeState } from "../lib/realtime/state";

const STATUS_TEXT: Record<RealtimeState["status"], string> = {
  idle: "Not connected",
  connecting: "Connecting…",
  waiting: "Waiting in line",
  live: "Live",
  ended: "Ended",
};

/** Session facts as text, never colour alone. */
export function RealtimeStatus({ state }: { state: RealtimeState }) {
  const rows: [string, string][] = [
    ["Status", STATUS_TEXT[state.status] + (state.queuePosition ? ` (#${state.queuePosition})` : "")],
    ["Mode", state.mode ? `${state.mode}${state.mock ? " (mock)" : ""}` : "–"],
    ["Refused modes", state.refused.map((r) => `${r.mode}: ${r.code}`).join(", ") || "none"],
    ["Signing detected", state.signing ? "● yes" : "○ no"],
    ["Recognising", state.recognizing ? "yes" : "no"],
    ["Input seconds", state.usageSeconds.toFixed(1)],
    ["End reason", state.endedReason ?? "–"],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="font-semibold">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
