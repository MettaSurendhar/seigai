import { describe, expect, it } from "vitest";
import type { DictionaryEntry } from "@signstage/shared";
import { learnFromCorrection, replacedSpans } from "./dictionary";

let n = 0;
const newId = () => `d${++n}`;
const learn = (raw: string, corrected: string, dictionary: DictionaryEntry[] = []) =>
  learnFromCorrection(raw, corrected, dictionary, newId);

describe("replacedSpans", () => {
  it("keeps multi-word replacements together", () => {
    expect(replacedSpans("it uses post gres today", "it uses PostgreSQL today")).toEqual([
      { heard: "post gres", meant: "PostgreSQL" },
    ]);
  });
});

describe("learnFromCorrection", () => {
  it("learns cafka → Kafka and enables it at once (a name)", () => {
    const { dictionary, learned } = learn("we use cafka for streams", "we use Kafka for streams");
    expect(learned).toEqual([
      { id: expect.any(String), heard: "cafka", meant: "Kafka", source: "rehearsal", hits: 1, enabled: true },
    ]);
    expect(dictionary).toEqual(learned);
  });

  it("ignores casing and punctuation edits", () => {
    expect(learn("we use kafka for streams", "We use Kafka for streams.").learned).toEqual([]);
  });

  it("ignores swaps of small words and long rewrites", () => {
    expect(learn("go to the store", "go to a store").learned).toEqual([]);
    expect(learn("one two three four five", "six seven eight nine ten").learned).toEqual([]);
  });

  it("needs two corrections for an ordinary word", () => {
    const first = learn("the cue is long", "the queue is long");
    expect(first.learned[0]).toMatchObject({ heard: "cue", meant: "queue", hits: 1, enabled: false });
    const second = learn("my cue grew", "my queue grew", first.dictionary);
    expect(second.dictionary).toHaveLength(1);
    expect(second.learned[0]).toMatchObject({ hits: 2, enabled: true });
  });

  it("restarts the count when the meaning changes, keeping manual rules manual", () => {
    const manual: DictionaryEntry = { id: "m", heard: "cue", meant: "queue", source: "manual", hits: 5, enabled: true };
    const { learned } = learn("a cue here", "a Q here", [manual]);
    expect(learned[0]).toMatchObject({ id: "m", meant: "Q", hits: 1, source: "manual", enabled: true });
  });

  it("strips punctuation from the meant side", () => {
    expect(learn("we chose cafka.", "we chose Kafka.").learned[0]?.meant).toBe("Kafka");
  });
});
