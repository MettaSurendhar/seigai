import { describe, expect, it } from "vitest";
import { AskText, joinItems } from "./askText";

describe("AskText", () => {
  it("joins finished items with the one in progress", () => {
    const t = new AskText();
    expect(t.delta("a", "how do")).toBe("how do");
    expect(t.delta("a", "how do you")).toBe("how do you");
    expect(t.finish("a", "how do you scale")).toBe("how do you scale");
    expect(t.delta("b", "it")).toBe("how do you scale it");
    expect(t.finish("b", "it today")).toBe("how do you scale it today");
    expect(t.finish("b", "it today")).toBe("how do you scale it today");
    expect(t.replace("typed instead")).toBe("typed instead");
  });
});

describe("joinItems", () => {
  it("mends a full stop that a pause put before a joining word", () => {
    expect(joinItems(["How does it handle Kafka streams.", "When the network is slow?"])).toBe("How does it handle Kafka streams when the network is slow?");
  });
  it("keeps real sentence breaks, questions and initials", () => {
    expect(joinItems(["Thanks for the talk.", "How does it scale?"])).toBe("Thanks for the talk. How does it scale?");
    expect(joinItems(["Is it fast?", "And cheap?"])).toBe("Is it fast? And cheap?");
    expect(joinItems(["", "  hello  "])).toBe("hello");
  });
});
