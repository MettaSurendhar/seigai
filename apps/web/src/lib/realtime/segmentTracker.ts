import { serverEventSchema, type RawEvent } from "./events";

export type FinalLine = { id: string; rawText: string; confidence?: number };

const MAX_LINE = 300;
const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Splits text over 300 characters at sentence ends (or spaces) so speech stays short. */
export function splitLong(text: string, max = MAX_LINE): string[] {
  if (text.length <= max) return [text];
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const parts: string[] = [];
  let current = "";
  const push = (piece: string) => {
    if (current && (current + piece).length > max) {
      parts.push(current.trim());
      current = "";
    }
    current += piece;
  };
  for (const sentence of sentences) {
    if (sentence.length <= max) push(sentence);
    else for (const word of sentence.split(/(?<=\s)/)) push(word);
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * Turns IRIS events into lines spoken exactly once, in order (docs/04 §2).
 * Continuous mode: a segment is sent the first time it is "final".
 * Utterance modes: each slr.transcript.done is one line.
 */
export class SegmentTracker {
  private emitted = new Set<string>();
  private continuous = false;
  /** Lines sent just before a reconnect, so the new call cannot repeat them. */
  private beforeReconnect: string[] = [];
  private recent: string[] = [];
  preview = "";

  constructor(private readonly emit: (line: FinalLine) => void) {}

  handle(raw: RawEvent): void {
    const parsed = serverEventSchema.safeParse(raw);
    if (!parsed.success) return;
    const event = parsed.data;
    if (event.type === "slr.transcript.delta") {
      if (event.segments.some((s) => s.status)) {
        this.continuous = true;
        for (const s of event.segments) if (s.status === "final") this.send(s.id, s.text);
        this.preview = event.segments
          .filter((s) => s.status !== "final")
          .map((s) => s.text)
          .join(" ")
          .trim();
      } else this.preview = event.text.trim();
    } else if (event.type === "slr.transcript.done") {
      if (this.continuous) for (const s of event.segments) this.send(s.id, s.text);
      else this.send(event.item_id, event.text, event.confidence ?? undefined);
      this.preview = "";
    }
  }

  /** A new call is starting: ids restart, old text must not be spoken again. */
  reset(): void {
    this.beforeReconnect = this.recent.slice(-3).map(normalize);
    this.continuous = false;
    this.preview = "";
  }

  private send(id: string, text: string, confidence?: number): void {
    if (this.emitted.has(id)) return;
    this.emitted.add(id);
    const clean = text.trim();
    if (!clean) return;
    const key = normalize(clean);
    if (this.beforeReconnect.includes(key)) {
      this.beforeReconnect = this.beforeReconnect.filter((t) => t !== key);
      return;
    }
    this.beforeReconnect = [];
    this.recent = [...this.recent.slice(-9), clean];
    const parts = splitLong(clean);
    parts.forEach((part, i) =>
      this.emit({ id: parts.length > 1 ? `${id}#${i + 1}` : id, rawText: part, confidence }),
    );
  }
}
