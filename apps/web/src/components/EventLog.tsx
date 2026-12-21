import type { LoggedEvent } from "../lib/realtime/events";

const DIR_LABEL = { in: "← in", out: "→ out", local: "• app" } as const;

/** Developer view of every event, newest last. */
export function EventLog({ log }: { log: LoggedEvent[] }) {
  if (log.length === 0) return <p>No events yet.</p>;
  return (
    <ol className="max-h-[28rem] space-y-1 overflow-auto rounded-lg border-2 border-stone-300 p-3 font-mono text-sm dark:border-stone-700">
      {log.map(({ at, dir, event }, i) => (
        <li key={i}>
          <details>
            <summary className="cursor-pointer">
              {(at / 1000).toFixed(2).padStart(7)}s {DIR_LABEL[dir]} <strong>{event.type}</strong>
            </summary>
            <pre className="overflow-x-auto whitespace-pre-wrap pl-4">{JSON.stringify(event, null, 2)}</pre>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** Saves the log in the fixture format, so a real session can become a mock fixture. */
export function downloadLog(log: LoggedEvent[], mode: string | undefined) {
  const fixture = {
    name: `recorded-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`,
    description: "Recorded on /dev/realtime.",
    synthetic: false,
    mode: mode ?? "C",
    events: log,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(fixture, null, 2)], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${fixture.name}.json` });
  link.click();
  URL.revokeObjectURL(url);
}
