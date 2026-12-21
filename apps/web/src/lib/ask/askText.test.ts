import { describe, expect, it } from "vitest";
import { AskText } from "./askText";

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
