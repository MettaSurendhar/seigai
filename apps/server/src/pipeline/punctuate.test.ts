import { describe, expect, it } from "vitest";
import { punctuate } from "./punctuate";

describe("punctuate", () => {
  it.each([
    ["how do you handle   errors", "How do you handle errors?"],
    ["i think kafka is great", "I think kafka is great."],
    ["Can I ask a follow-up", "Can I ask a follow-up?"],
    ["Already done.", "Already done."],
    ["is it fast?", "Is it fast?"],
    ["  ", ""],
  ])("%s", (input, expected) => {
    expect(punctuate(input)).toBe(expected);
  });
});
