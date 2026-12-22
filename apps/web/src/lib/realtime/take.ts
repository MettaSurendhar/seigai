import { serverEventSchema, type LoggedEvent } from "./events";

export type CollectedTake = {
  rawText: string;
  segmentIds: string[];
  /** Lowest confidence of the utterances, or null when Sign-Speak gave none. */
  confidence: number | null;
};

/**
 * What IRIS heard in one take: every finished utterance in order, or the last
 * in-progress text if none finished.
 */
export function collectTake(log: LoggedEvent[]): CollectedTake {
  const done: { text: string; ids: string[]; confidence: number | null }[] = [];
  let lastDelta: { text: string; ids: string[] } | undefined;
  for (const { dir, event } of log) {
    if (dir !== "in") continue;
    const parsed = serverEventSchema.safeParse(event);
    if (!parsed.success) continue;
    const e = parsed.data;
    if (e.type === "slr.transcript.done") {
      done.push({ text: e.text.trim(), ids: e.segments.map((s) => s.id), confidence: e.confidence ?? null });
    } else if (e.type === "slr.transcript.delta") {
      lastDelta = { text: e.text.trim(), ids: e.segments.map((s) => s.id) };
    }
  }
  if (done.length > 0) {
    const scores = done.map((d) => d.confidence).filter((c): c is number => c !== null);
    return {
      rawText: done.map((d) => d.text).filter(Boolean).join(" "),
      segmentIds: done.flatMap((d) => d.ids),
      confidence: scores.length > 0 ? Math.min(...scores) : null,
    };
  }
  return { rawText: lastDelta?.text ?? "", segmentIds: lastDelta?.ids ?? [], confidence: null };
}

/** True when IRIS saw no signing at all in this take, so there is nothing to wait for. */
export function takeQuiet(log: LoggedEvent[]): boolean {
  return !log.some(({ dir, event }) => dir === "in" && (event.type === "slr.started" || event.type === "slr.transcript.delta" || event.type === "slr.transcript.done"));
}

/** True once a take can be closed: an utterance finished after Stop, or nothing is still running. */
export function takeSettled(log: LoggedEvent[], stoppedAt: number): boolean {
  let recognizing = false;
  let doneAfterStop = false;
  let anyDone = false;
  for (const { at, dir, event } of log) {
    if (dir !== "in") continue;
    if (event.type === "slr.started") recognizing = true;
    if (event.type === "slr.stopped") recognizing = false;
    if (event.type === "slr.transcript.done") {
      anyDone = true;
      if (at >= stoppedAt) doneAfterStop = true;
    }
    if (event.type === "session.ended") return true;
  }
  return doneAfterStop || (anyDone && !recognizing);
}
