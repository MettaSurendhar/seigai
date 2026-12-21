import type { Line, Question } from "@signstage/shared";

const spoken = (lines: Line[]) =>
  lines.filter((l) => l.status === "spoken" || l.status === "speaking").sort((a, b) => a.createdAt - b.createdAt);
const startOf = (l: Line) => l.createdAt + (l.delayMs ?? 0);

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Plain-text transcript: what the room heard, then the audience questions. */
export function transcriptText(title: string, lines: Line[], questions: Question[]): string {
  const said = spoken(lines).map((l) => `[${clock(startOf(l))}] ${l.text}`);
  const asked = [...questions]
    .filter((q) => q.final)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((q) => `[${clock(q.createdAt)}] ${q.askerName || "Audience"}: ${q.text}${q.answered ? " (answered)" : ""}`);
  return [`${title}: transcript`, "", "Spoken", ...said, "", "Questions", ...(asked.length ? asked : ["(none)"]), ""].join("\n");
}

const vttTime = (ms: number) => {
  const t = Math.max(0, Math.round(ms));
  const h = Math.floor(t / 3_600_000);
  const m = Math.floor((t % 3_600_000) / 60_000);
  const s = Math.floor((t % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(t % 1000, 3)}`;
};

/** WebVTT captions of the spoken lines, timed from the first line. */
export function transcriptVtt(lines: Line[]): string {
  const said = spoken(lines);
  if (said.length === 0) return "WEBVTT\n";
  const t0 = startOf(said[0]!);
  const cues = said.map((line, i) => {
    const start = startOf(line) - t0;
    const next = said[i + 1];
    const end = next ? Math.min(startOf(next) - t0, start + 8000) : start + 4000;
    return `${i + 1}\n${vttTime(start)} --> ${vttTime(Math.max(end, start + 500))}\n${line.text}`;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}
