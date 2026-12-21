import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RealtimeSecretResponse } from "@signstage/shared";
import { fixtureFor, fixtures } from "../mock/fixtures";
import { MockRealtime } from "./mockRealtime";
import { serverEventSchema, type RawEvent } from "./realtime/events";

const secret = {} as RealtimeSecretResponse;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("fixtures", () => {
  it.each(fixtures.map((f) => [f.name, f] as const))("%s holds only valid Sign-Speak events", (_name, fixture) => {
    for (const { dir, event } of fixture.events) {
      if (dir === "in") expect(serverEventSchema.safeParse(event).success, event.type).toBe(true);
    }
    const times = fixture.events.map((e) => e.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("picks by name, then by mode", () => {
    expect(fixtureFor("disconnect-mid-talk", "A").name).toBe("disconnect-mid-talk");
    expect(fixtureFor(undefined, "C").name).toBe("manual-utterances");
  });
});

describe("MockRealtime", () => {
  it("replays a continuous session with its timing", async () => {
    const got: RawEvent[] = [];
    const mock = new MockRealtime(fixtureFor("continuous-cafka", "A"));
    await mock.open(secret, (e) => got.push(e));
    await vi.advanceTimersByTimeAsync(2199);
    expect(got.map((e) => e.type)).toEqual(["session.created", "session.waiting"]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(got.at(-2)?.type).toBe("slr.transcript.done");
    expect(String(got.at(-2)?.text)).toContain("cafka");
  });

  it("waits for the app's Start and Stop in manual mode, even if sent early", async () => {
    const got: string[] = [];
    const mock = new MockRealtime(fixtureFor("manual-utterances", "C"));
    await mock.open(secret, (e) => got.push(e.type));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(got.at(-1)).toBe("session.admitted");
    mock.send({ type: "slr.start" });
    mock.send({ type: "slr.stop" });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(got.filter((t) => t === "slr.transcript.done")).toHaveLength(1);
    expect(got.at(-1)).toBe("usage.update");
  });

  it("stops replaying when closed", async () => {
    const got: string[] = [];
    const mock = new MockRealtime(fixtureFor("continuous-cafka", "A"));
    await mock.open(secret, (e) => got.push(e.type));
    await vi.advanceTimersByTimeAsync(3000);
    await mock.close();
    const count = got.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(got).toHaveLength(count);
  });
});
