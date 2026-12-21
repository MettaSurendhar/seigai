import { describe, expect, it } from "vitest";
import { guardLlmOutput, llmChanges, llmStage, type LlmFixer } from "./llmFixer";

const stage2 = { text: "we use kafka to stream check-in events", changes: [] };
const input = { glossary: ["Kafka"], slideText: "Kafka streams every check-in event", previousLines: [] };
const fake = (reply: string | undefined, delayMs = 0): LlmFixer => ({
  fix: () => new Promise((resolve) => setTimeout(() => resolve(reply), delayMs)),
});

describe("guardLlmOutput", () => {
  const allowed = "Kafka streams every check-in event";
  it("accepts casing and punctuation fixes", () => {
    expect(guardLlmOutput("we use kafka", "We use Kafka.", allowed)).toBeUndefined();
  });
  it.each([
    ["we use kafka for streams today", "we use Kafka", "length changed by more than 30%"],
    ["wait time fell to five", "wait time fell to 5", "new number"],
    ["wait time fell to five", "wait time fell to six", "new number"],
    ["the queue was long", "the patient queue was very long indeed sadly", "length changed by more than 30%"],
    ["we built a very nice tool here", "we built a big new cool fun tool", "more than 3 new words"],
    ["hello", "", "empty"],
  ])("rejects %s → %s", (from, to, reason) => {
    expect(guardLlmOutput(from, to, allowed)).toBe(reason);
  });
  it("allows numbers and words that are on the slide", () => {
    expect(guardLlmOutput("wait fell to five", "Wait fell to 5", "from 40 to 5")).toBeUndefined();
  });
});

describe("llmStage", () => {
  it("applies a safe fix and lists the changed words", async () => {
    const result = await llmStage(stage2, input, fake("We use Kafka to stream check-in events."), 700);
    expect(result.llm).toBe("changed");
    expect(result.text).toBe("We use Kafka to stream check-in events.");
    expect(result.changes.every((c) => c.reason === "llm")).toBe(true);
  });

  it("keeps stage 2 when the LLM fails, is too slow, or breaks a guard", async () => {
    expect((await llmStage(stage2, input, fake(undefined), 700)).llm).toBe("failed");
    expect((await llmStage(stage2, input, fake("We use Kafka.", 200), 50)).llm).toBe("failed");
    const rejected = await llmStage(stage2, input, fake("we use kafka to stream 40 check-in events"), 700);
    expect(rejected).toMatchObject({ llm: "rejected", text: stage2.text });
    expect((await llmStage(stage2, input, fake(stage2.text), 700)).llm).toBe("unchanged");
  });
});

describe("llmChanges", () => {
  it("pairs replaced words", () => {
    expect(llmChanges("we use cafka", "We use Kafka")).toEqual([
      { from: "we", to: "We", reason: "llm" },
      { from: "cafka", to: "Kafka", reason: "llm" },
    ]);
  });
});

describe("fixLine with the AI stage", async () => {
  const { fixLine } = await import("./fixLine");
  const { samplePresentation } = await import("../store/testing");
  it("runs the dictionary first, then the AI on its output", async () => {
    let seen = "";
    const fixer: LlmFixer = { fix: async ({ text }) => ((seen = text), `${text.charAt(0).toUpperCase()}${text.slice(1)}.`) };
    const result = await fixLine("we use cafka", samplePresentation(), 0, { fixer, timeoutMs: 700 });
    expect(seen).toBe("we use Kafka");
    expect(result.text).toBe("We use Kafka.");
    expect(result.changes.map((c) => c.reason)).toEqual(["dictionary", "llm", "llm"]);
  });
});
