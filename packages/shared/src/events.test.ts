import { describe, expect, it } from "vitest";
import { audienceToServer, presenterToServer, serverToAudience } from "./events";
import { idSchema } from "./models";

describe("socket payload schemas", () => {
  it("accepts a valid line and trims it", () => {
    const line = presenterToServer["line:final"].parse({
      id: "seg_1",
      rawText: " Hello ",
      slideIndex: 0,
    });
    expect(line.rawText).toBe("Hello");
  });

  it.each([
    ["blank text", { id: "seg_1", rawText: "   ", slideIndex: 0 }],
    ["negative slide", { id: "seg_1", rawText: "Hi", slideIndex: -1 }],
    ["missing id", { rawText: "Hi", slideIndex: 0 }],
    ["not an object", "Hi"],
  ])("rejects a line with %s", (_name, payload) => {
    expect(presenterToServer["line:final"].safeParse(payload).success).toBe(false);
  });

  it.each(["abcd", "ABC", "ABCDE", "ABIO", "AB1D"])("rejects room code %s", (roomCode) => {
    expect(audienceToServer["audience:join"].safeParse({ roomCode }).success).toBe(false);
  });

  it("rejects an unknown hold mode", () => {
    const result = presenterToServer["voice:hold"].safeParse({ hold: true, mode: "later" });
    expect(result.success).toBe(false);
  });

  it("needs exactly one audio source", () => {
    const base = { lineId: "a", text: "Hi", mime: "audio/mpeg" };
    const schema = serverToAudience["voice:play"];
    expect(schema.safeParse(base).success).toBe(false);
    expect(schema.safeParse({ ...base, audioUrl: "/a", audioBase64: "x" }).success).toBe(false);
    expect(schema.safeParse({ ...base, audioUrl: "/a" }).success).toBe(true);
  });

  it("rejects ids that could escape a folder", () => {
    expect(idSchema.safeParse("../secret").success).toBe(false);
    expect(idSchema.safeParse("demo-talk").success).toBe(true);
  });
});
