import path from "node:path";
import { describe, expect, it } from "vitest";
import { tempDir } from "../store/testing";
import { EventLog } from "./eventLog";
import { summarize } from "./summary";

const DAY = 86_400_000;
const t0 = Date.UTC(2026, 11, 20, 12);
const phone = { type: "mobile" as const, os: "iOS", browser: "Safari" };
const laptop = { type: "desktop" as const, os: "Windows", browser: "Chrome" };

describe("EventLog", () => {
  it("appends to daily files and reads a period back", async () => {
    const dir = path.join(await tempDir(), "usage");
    const log = new EventLog(dir);
    log.record({ t: t0, type: "page_view", v: "a" });
    log.record({ t: t0 + DAY, type: "live_start", v: "a" });
    log.record({ t: t0 + 2 * DAY, type: "audience_join", v: "b" });
    expect((await log.read()).map((e) => e.type)).toEqual(["page_view", "live_start", "audience_join"]);
    expect((await log.read(t0 + DAY)).map((e) => e.type)).toEqual(["live_start", "audience_join"]);
  });
});

describe("summarize", () => {
  it("counts devices, presenters, audience, features and the device mix", () => {
    const events = [
      { t: t0, type: "page_view", v: "a", device: laptop },
      { t: t0, type: "talk_created", v: "a" },
      { t: t0, type: "sign_speak_session", v: "a", props: { purpose: "presenter" } },
      { t: t0 + DAY, type: "audience_join", v: "b", role: "audience" as const, device: phone },
      { t: t0 + DAY, type: "audience_join", v: "c", role: "audience" as const, device: phone },
      { t: t0 + DAY, type: "line_voiced", v: "a" },
      { t: t0 + DAY, type: "question_received", v: "b" },
    ];
    const report = summarize(events, t0 - DAY, t0 + DAY);
    expect(report.totals).toEqual({ devices: 3, presenters: 1, audience: 2, events: 7, liveSessions: 1, linesVoiced: 1, questions: 1 });
    expect(report.byDay.map((d) => d.devices)).toEqual([0, 1, 3]);
    expect(report.features.find((f) => f.name === "audience_join")).toEqual({ name: "audience_join", events: 2, devices: 2 });
    expect(report.features.some((f) => f.name === "page_view")).toBe(false);
    expect(report.deviceTypes).toEqual([{ name: "mobile", events: 2, devices: 2 }, { name: "desktop", events: 1, devices: 1 }]);
    expect(report.recent[0]?.type).toBe("question_received");
  });

  it("shows the admin's own events but never counts them as a device", () => {
    const events = [
      { t: t0, type: "page_view", v: "team", device: laptop },
      { t: t0, type: "voice_preview", v: "team" },
      { t: t0, type: "page_view", v: "a", device: phone },
    ];
    const report = summarize(events, t0 - 1, t0 + 1);
    expect(report.totals).toMatchObject({ devices: 1, presenters: 0, events: 3 });
    expect(report.byDay[0]?.devices).toBe(1);
    expect(report.deviceTypes).toEqual([{ name: "mobile", events: 1, devices: 1 }]);
    expect(report.features).toEqual([{ name: "voice_preview", events: 1, devices: 0 }]);
    expect(report.recent).toHaveLength(3);
  });
});
