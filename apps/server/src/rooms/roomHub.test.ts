import { describe, expect, it } from "vitest";
import { samplePresentation } from "../store/testing";
import type { VoiceQueueDeps } from "../pipeline/voiceQueue";
import { RoomHub } from "./roomHub";
import { newRoomCode } from "./roomCode";

const deps = (): VoiceQueueDeps => ({
  synthesize: async () => ({ mp3: Buffer.alloc(0), durationMs: 0 }),
  onLine: () => undefined,
  onPlay: () => undefined,
  onStop: () => undefined,
  onError: () => undefined,
  rate: () => 1,
});

describe("room codes", () => {
  it("are 4 letters without I or O, and unique", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const code = newRoomCode((c) => seen.has(c));
      expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
      seen.add(code);
    }
    expect(seen.size).toBe(500);
  });

  it("retry when a code is taken", () => {
    const values = [0, 0, 0, 0, 0.99, 0, 0, 0];
    let i = 0;
    expect(newRoomCode((c) => c === "AAAA", () => values[i++ % values.length]!)).toBe("ZAAA");
  });
});

describe("Room raise-hand line", () => {
  const room = () => {
    const r = new RoomHub().create(samplePresentation(), deps, 1000);
    for (const id of ["a", "b", "c"]) r.listeners.set(id, { roomDevice: false });
    return r;
  };

  it("is first in, first out, with one asker at a time", () => {
    const r = room();
    r.raiseHand("a");
    r.raiseHand("b");
    r.raiseHand("a");
    expect(r.grantNext()).toBe("a");
    expect(r.grantNext()).toBeUndefined();
    r.lowerHand("a");
    expect(r.grantNext()).toBe("b");
    expect(r.handQueue).toEqual([]);
  });

  it("does not grant while questions are paused or after the end", () => {
    const r = room();
    r.raiseHand("a");
    r.questionsPaused = true;
    expect(r.grantNext()).toBeUndefined();
    r.questionsPaused = false;
    r.end();
    expect(r.grantNext()).toBeUndefined();
  });

  it("frees the turn when the asker leaves", () => {
    const r = room();
    r.raiseHand("a");
    r.raiseHand("b");
    r.grantNext();
    r.removeListener("a");
    expect(r.activeAskerId).toBeUndefined();
    expect(r.grantNext()).toBe("b");
  });

  it("lets the presenter choose an asker, keeping the current one first in line", () => {
    const r = room();
    r.raiseHand("a");
    r.raiseHand("b");
    r.grantNext();
    expect(r.grant("b")).toBe(true);
    expect(r.activeAskerId).toBe("b");
    expect(r.handQueue).toEqual(["a"]);
    expect(r.grant("zzz")).toBe(false);
  });
});

describe("RoomHub cleanup", () => {
  it("forgets ended and abandoned rooms", () => {
    const hub = new RoomHub();
    const ended = hub.create(samplePresentation(), deps, 0);
    const abandoned = hub.create(samplePresentation(), deps, 0);
    const live = hub.create(samplePresentation(), deps, 0);
    ended.end();
    abandoned.presenterLeftAt = Date.now();
    hub.sweep(Date.now() + 11 * 60_000);
    expect(hub.get(ended.code)).toBeUndefined();
    expect(hub.get(abandoned.code)).toBeDefined();
    hub.sweep(Date.now() + 31 * 60_000);
    expect(hub.get(abandoned.code)).toBeUndefined();
    expect(hub.get(live.code)).toBeDefined();
  });
});
