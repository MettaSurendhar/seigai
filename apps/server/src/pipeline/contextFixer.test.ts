import { describe, expect, it } from "vitest";
import type { DictionaryEntry, Slide } from "@signstage/shared";
import { fixText, type FixContext } from "./contextFixer";

const rule = (heard: string, meant: string, enabled = true): DictionaryEntry => ({
  id: heard,
  heard,
  meant,
  source: "rehearsal",
  hits: 1,
  enabled,
});
const slides: Slide[] = [
  { index: 0, text: "Real-time data with Apache Kafka" },
  { index: 1, text: "PostgreSQL stores the history\nGrafana shows the queue" },
];
const context = (changes: Partial<FixContext> = {}): FixContext => ({
  dictionary: [],
  glossary: [],
  slides: [],
  slideIndex: 0,
  ...changes,
});

describe("fixText: dictionary stage", () => {
  it("replaces learned phrases, whole words only, case-insensitively", () => {
    const result = fixText("We use Cafka and cafkas, then cafka.", context({ dictionary: [rule("cafka", "Kafka")] }));
    expect(result.text).toBe("We use Kafka and cafkas, then Kafka.");
    expect(result.changes).toEqual([
      { from: "Cafka", to: "Kafka", reason: "dictionary" },
      { from: "cafka", to: "Kafka", reason: "dictionary" },
    ]);
  });

  it("prefers the longest phrase and skips disabled rules", () => {
    const dictionary = [rule("post", "Post"), rule("post gres", "PostgreSQL"), rule("data", "DATA", false)];
    expect(fixText("our post gres data", context({ dictionary })).text).toBe("our PostgreSQL data");
  });

  it("capitalises a lower-case rule at the start of a sentence", () => {
    const dictionary = [rule("cue", "queue")];
    expect(fixText("cue is long. cue again", context({ dictionary })).text).toBe("Queue is long. Queue again");
  });
});

describe("fixText: glossary stage", () => {
  it("fixes close misspellings of slide and glossary terms", () => {
    const result = fixText("Grafanna shows postgresql data", context({ slides, slideIndex: 1 }));
    expect(result.text).toBe("Grafana shows PostgreSQL data");
    expect(result.changes.map((c) => c.reason)).toEqual(["glossary", "glossary"]);
  });

  it("joins words written apart and fingerspelled letters", () => {
    expect(fixText("we chose post gres", context({ slides })).text).toBe("we chose PostgreSQL");
    expect(fixText("we use K-A-F-K-A daily", context({ glossary: ["Kafka"] })).text).toBe("we use Kafka daily");
    expect(fixText("we use k a f k a", context({ glossary: ["Kafka"] })).text).toBe("we use Kafka");
  });

  it("never swallows a neighbouring word into a term", () => {
    expect(fixText("send event to grafana", context({ slides })).text).toBe("send event to Grafana");
    expect(fixText("data goes into kafka now", context({ slides })).text).toBe("data goes into Kafka now");
  });

  it("never changes common words or text far from any term", () => {
    const text = "The graph shows the queue at the clinic, and Zorblat too.";
    expect(fixText(text, context({ slides, glossary: ["Grafana", "Kafka"] }))).toEqual({ text, changes: [] });
  });

  it("respects the threshold and the length guard", () => {
    expect(fixText("Grafanna", context({ glossary: ["Grafana"] }), { threshold: 0.99 }).changes).toEqual([]);
    expect(fixText("Kafkaesquely", context({ glossary: ["Kafka"] })).changes).toEqual([]);
  });

  it("does not touch words the dictionary already fixed", () => {
    const result = fixText("cafka", context({ dictionary: [rule("cafka", "Kafka")], glossary: ["Kafka"] }));
    expect(result.changes).toEqual([{ from: "cafka", to: "Kafka", reason: "dictionary" }]);
  });

  it("returns the text unchanged when there is no context", () => {
    expect(fixText("Hello everyone.", context())).toEqual({ text: "Hello everyone.", changes: [] });
  });
});
