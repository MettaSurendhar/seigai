import { describe, expect, it } from "vitest";
import { DailyLimits } from "./dailyLimits";

describe("DailyLimits", () => {
  it("limits each device and all devices, and resets each day", () => {
    let now = new Date("2026-12-23T10:00:00Z");
    const limits = new DailyLimits(() => now);
    expect(limits.take("a", "live", 2, 3)).toBe(true);
    expect(limits.take("a", "live", 2, 3)).toBe(true);
    expect(limits.take("a", "live", 2, 3)).toBe(false);
    expect(limits.take("b", "live", 2, 3)).toBe(true);
    expect(limits.take("c", "live", 2, 3)).toBe(false);
    expect(limits.take("c", "preview", 2, 3)).toBe(true);
    now = new Date("2026-12-24T00:00:01Z");
    expect(limits.take("c", "live", 2, 3)).toBe(true);
  });
});
