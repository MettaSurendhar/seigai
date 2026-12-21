import { describe, expect, it, vi } from "vitest";
import type { SignSpeakRequest } from "./client";
import { SignSpeakUsage } from "./usage";

const report = (used: number) => ({
  object: "usage_report",
  quota: { period: "rolling_30d", input_seconds: { limit_seconds: 6000, used_seconds: used } },
  data: [],
});

describe("SignSpeakUsage", () => {
  it("asks for the last 30 days and caches for a minute", async () => {
    let now = 1_800_000_000_000;
    const request = vi.fn<SignSpeakRequest>().mockResolvedValueOnce(report(10)).mockResolvedValueOnce(report(20));
    const usage = new SignSpeakUsage(request, () => now);
    expect(await usage.read()).toEqual({ usedSeconds: 10, limitSeconds: 6000 });
    expect(request.mock.calls[0]?.[0]).toBe(`/usage?start_time=${1_800_000_000 - 2_592_000}&bucket=day`);
    now += 59_000;
    expect((await usage.read()).usedSeconds).toBe(10);
    now += 2_000;
    expect((await usage.read()).usedSeconds).toBe(20);
  });
});
