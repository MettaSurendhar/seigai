import { describe, expect, it } from "vitest";
import { fixtureFor } from "../../mock/fixtures";
import type { LoggedEvent } from "./events";
import { collectTake, takeQuiet, takeSettled } from "./take";

const ev = (at: number, event: LoggedEvent["event"]): LoggedEvent => ({ at, dir: "in", event });
const done = (at: number, text: string, confidence: number | null) =>
  ev(at, { type: "slr.transcript.done", item_id: `i${at}`, text, segments: [{ id: `s${at}`, text }], confidence });

describe("collectTake", () => {
  it("joins finished utterances and keeps the lowest confidence", () => {
    const take = collectTake([done(1, "Hello.", 0.7), done(2, " Welcome. ", 0.5)]);
    expect(take).toEqual({ rawText: "Hello. Welcome.", segmentIds: ["s1", "s2"], confidence: 0.5 });
  });

  it("falls back to the last in-progress text", () => {
    const take = collectTake([
      ev(1, { type: "slr.transcript.delta", item_id: "i", text: "Hel", segments: [{ id: "a", text: "Hel" }] }),
      ev(2, { type: "slr.transcript.delta", item_id: "i", text: "Hello all", segments: [{ id: "a", text: "Hello all" }] }),
    ]);
    expect(take).toEqual({ rawText: "Hello all", segmentIds: ["a"], confidence: null });
  });

  it("reads the cafka fixture", () => {
    expect(collectTake(fixtureFor("continuous-cafka", "A").events).rawText).toContain("we use cafka.");
  });
});

describe("takeSettled", () => {
  it("waits for an utterance after Stop while recognition runs", () => {
    const log = [ev(1, { type: "slr.started" }), done(2, "a", 1)];
    expect(takeSettled(log, 5)).toBe(false);
    expect(takeSettled([...log, done(6, "b", 1)], 5)).toBe(true);
    expect(takeSettled([...log, ev(6, { type: "slr.stopped" })], 5)).toBe(true);
    expect(takeSettled([ev(1, { type: "session.ended", reason: "expired" })], 5)).toBe(true);
  });
});

describe("takeQuiet", () => {
  it("is true until IRIS starts recognising", () => {
    const at = (type: string, n: number) => ({ at: n, dir: "in" as const, event: { type } });
    expect(takeQuiet([at("session.created", 1), at("session.admitted", 2)])).toBe(true);
    expect(takeQuiet([at("session.admitted", 2), at("slr.started", 3)])).toBe(false);
  });
});
