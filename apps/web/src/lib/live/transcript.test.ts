import { describe, expect, it } from "vitest";
import type { Line, Question } from "@signstage/shared";
import { transcriptText, transcriptVtt } from "./transcript";

const line = (id: string, text: string, createdAt: number, status: Line["status"] = "spoken"): Line => ({
  id, rawText: text, text, changes: [], slideIndex: 0, status, createdAt, delayMs: 1000,
});
const lines = [line("a", "Hello everyone.", 0), line("b", "Dropped line.", 1000, "dropped"), line("c", "We use Kafka.", 3000)];
const questions: Question[] = [
  { id: "q", askerName: "Ann", text: "How does it scale?", final: true, tags: [], answered: true, createdAt: 9000 },
  { id: "r", text: "half", final: false, tags: [], answered: false, createdAt: 9500 },
];

describe("transcript export", () => {
  it("lists spoken lines and finished questions, skipping dropped lines", () => {
    const text = transcriptText("Demo talk", lines, questions);
    expect(text).toContain("Hello everyone.");
    expect(text).toContain("We use Kafka.");
    expect(text).not.toContain("Dropped line.");
    expect(text).toContain("Ann: How does it scale? (answered)");
    expect(text).not.toContain("half");
  });

  it("writes WebVTT cues timed from the first spoken line", () => {
    expect(transcriptVtt(lines)).toBe(
      "WEBVTT\n\n1\n00:00:00.000 --> 00:00:03.000\nHello everyone.\n\n2\n00:00:03.000 --> 00:00:07.000\nWe use Kafka.\n",
    );
    expect(transcriptVtt([])).toBe("WEBVTT\n");
  });
});
