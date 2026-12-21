import { describe, expect, it } from "vitest";
import { fixtureFor } from "../../mock/fixtures";
import { SegmentTracker, splitLong, type FinalLine } from "./segmentTracker";

type Seg = { id: string; text: string; status?: "tentative" | "finalizing" | "final" };
const delta = (segments: Seg[]) => ({ type: "slr.transcript.delta", item_id: "i", text: segments.map((s) => s.text).join(" "), segments });
const done = (item_id: string, text: string, segments: Seg[] = [], confidence?: number) => ({ type: "slr.transcript.done", item_id, text, segments, confidence });
const setup = () => {
  const lines: FinalLine[] = [];
  return { tracker: new SegmentTracker((l) => lines.push(l)), lines };
};

describe("SegmentTracker, continuous mode", () => {
  it("emits each segment once, in order, when it becomes final", () => {
    const { tracker, lines } = setup();
    tracker.handle(delta([{ id: "a", text: "Hello", status: "tentative" }]));
    expect(lines).toEqual([]);
    expect(tracker.preview).toBe("Hello");
    tracker.handle(delta([{ id: "a", text: "Hello all.", status: "final" }, { id: "b", text: "Today", status: "tentative" }]));
    tracker.handle(delta([{ id: "a", text: "Hello all.", status: "final" }, { id: "b", text: "Today we", status: "finalizing" }]));
    tracker.handle(delta([{ id: "a", text: "Hello all.", status: "final" }, { id: "b", text: "Today we start.", status: "final" }]));
    expect(lines.map((l) => [l.id, l.rawText])).toEqual([["a", "Hello all."], ["b", "Today we start."]]);
    expect(tracker.preview).toBe("");
  });

  it("speaks the final text when it changed while finalizing", () => {
    const { tracker, lines } = setup();
    tracker.handle(delta([{ id: "a", text: "Our clinic waited.", status: "finalizing" }]));
    tracker.handle(delta([{ id: "a", text: "Patients waited.", status: "final" }]));
    expect(lines.map((l) => l.rawText)).toEqual(["Patients waited."]);
  });

  it("ignores tentative segments that disappear", () => {
    const { tracker, lines } = setup();
    tracker.handle(delta([{ id: "x", text: "uh", status: "tentative" }]));
    tracker.handle(delta([{ id: "y", text: "Right.", status: "final" }]));
    expect(lines.map((l) => l.id)).toEqual(["y"]);
  });

  it("sends final segments left over at done, without repeats", () => {
    const { tracker, lines } = setup();
    tracker.handle(delta([{ id: "a", text: "One.", status: "final" }, { id: "b", text: "Two", status: "tentative" }]));
    tracker.handle(done("i", "One. Two.", [{ id: "a", text: "One." }, { id: "b", text: "Two." }]));
    expect(lines.map((l) => l.rawText)).toEqual(["One.", "Two."]);
  });

  it("replays the cafka fixture as four lines", () => {
    const { tracker, lines } = setup();
    for (const e of fixtureFor("continuous-cafka", "A").events) if (e.dir === "in") tracker.handle(e.event);
    expect(lines.map((l) => l.rawText)).toEqual([
      "Hello everyone.",
      "Today I will show how we use cafka.",
      "Patients waited forty minutes.",
      "Now they wait five.",
    ]);
  });
});

describe("SegmentTracker, utterance modes", () => {
  it("emits one line per done, with confidence, and previews deltas", () => {
    const { tracker, lines } = setup();
    tracker.handle({ type: "slr.transcript.delta", item_id: "i1", text: "Our wait", segments: [] });
    expect(tracker.preview).toBe("Our wait");
    tracker.handle(done("i1", "Our wait time fell.", [], 0.7));
    tracker.handle(done("i1", "Our wait time fell.", [], 0.7));
    expect(lines).toEqual([{ id: "i1", rawText: "Our wait time fell.", confidence: 0.7 }]);
  });

  it("skips empty text", () => {
    const { tracker, lines } = setup();
    tracker.handle(done("i1", "   "));
    expect(lines).toEqual([]);
  });
});

describe("SegmentTracker, reconnect", () => {
  it("does not repeat text spoken just before the call dropped", () => {
    const { tracker, lines } = setup();
    tracker.handle(done("old1", "We stream every check-in event."));
    tracker.reset();
    tracker.handle(done("new1", "We stream every check-in event."));
    tracker.handle(done("new2", "Grafana shows the queue."));
    tracker.handle(done("new3", "We stream every check-in event."));
    expect(lines.map((l) => l.id)).toEqual(["old1", "new2", "new3"]);
  });
});

describe("splitLong", () => {
  it("keeps short text whole and splits long text at sentence ends", () => {
    expect(splitLong("Short.")).toEqual(["Short."]);
    const long = `${"A".repeat(200)}. ${"B".repeat(150)}. ${"C".repeat(50)}.`;
    const parts = splitLong(long);
    expect(parts).toHaveLength(2);
    expect(parts.every((p) => p.length <= 300)).toBe(true);
    expect(parts.join(" ")).toBe(long);
  });

  it("splits at spaces when one sentence is too long", () => {
    const parts = splitLong(Array.from({ length: 100 }, () => "word").join(" "), 50);
    expect(parts.every((p) => p.length <= 50)).toBe(true);
    expect(parts.join(" ")).toBe(Array.from({ length: 100 }, () => "word").join(" "));
  });

  it("gives split parts their own ids", () => {
    const { tracker, lines } = setup();
    tracker.handle(done("i", `${"x ".repeat(160)}end.`));
    expect(lines.map((l) => l.id)).toEqual(["i#1", "i#2"]);
  });
});
