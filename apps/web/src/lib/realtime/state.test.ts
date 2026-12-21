import { describe, expect, it } from "vitest";
import type { LoggedEvent } from "./events";
import { initialRealtimeState, reduceRealtime, type RealtimeState } from "./state";

const run = (...events: [LoggedEvent["dir"], LoggedEvent["event"]][]): RealtimeState =>
  events.reduce((s, [dir, event], at) => reduceRealtime(s, { at, dir, event }), initialRealtimeState);

const minted = { type: "local.minted", mode: "B", mock: false, attempts: [{ mode: "A", code: "beta_required" }] };

describe("reduceRealtime", () => {
  it("follows a session from minting to live", () => {
    const waiting = run(["local", minted], ["in", { type: "session.waiting", queue_position: 2 }]);
    expect(waiting).toMatchObject({ status: "waiting", queuePosition: 2, mode: "B" });
    expect(waiting.refused).toEqual([{ mode: "A", code: "beta_required" }]);
    expect(run(["local", minted], ["in", { type: "session.waiting", session: { queue_position: 3 } }]).queuePosition).toBe(3);
    const live = run(["local", minted], ["in", { type: "session.waiting", queue_position: 1 }], ["in", { type: "session.admitted", session: { id: "call_1" } }]);
    expect(live).toMatchObject({ status: "live", queuePosition: null });
  });

  it("tracks signing, usage, previews and finished utterances", () => {
    const s = run(
      ["local", minted],
      ["in", { type: "sign_activity_detection.activity", state: "signing" }],
      ["in", { type: "slr.started" }],
      ["in", { type: "usage.update", usage: { input_seconds: 3.5 } }],
      ["in", { type: "slr.transcript.delta", item_id: "i1", text: "Hi", segments: [{ id: "s1", text: "Hi", status: "tentative" }] }],
    );
    expect(s).toMatchObject({ signing: true, recognizing: true, usageSeconds: 3.5, preview: { text: "Hi" } });
    const done = reduceRealtime(s, { at: 9, dir: "in", event: { type: "slr.transcript.done", item_id: "i1", text: "Hi there.", segments: [], confidence: 0.6 } });
    expect(done.preview.text).toBe("");
    expect(done.transcripts).toEqual([{ itemId: "i1", text: "Hi there.", confidence: 0.6 }]);
  });

  it("keeps the end reason and errors", () => {
    const s = run(
      ["local", minted],
      ["in", { type: "error", fatal: true, error: { type: "api_error", code: "internal_error", message: "Worker died" } }],
      ["in", { type: "session.ended", reason: "worker_error" }],
      ["local", { type: "local.closed" }],
    );
    expect(s).toMatchObject({ status: "ended", endedReason: "worker_error", error: { code: "internal_error" } });
  });

  it("shows why we hung up", () => {
    const idle = run(["local", minted], ["local", { type: "local.hangup", reason: "idle" }], ["local", { type: "local.closed" }]);
    expect(idle).toMatchObject({ status: "ended", endedReason: "idle" });
    const user = run(["local", minted], ["local", { type: "local.hangup", reason: "user" }], ["local", { type: "local.closed" }]);
    expect(user.endedReason).toBe("hung_up");
  });

  it("ignores unknown and malformed events", () => {
    const before = run(["local", minted]);
    expect(reduceRealtime(before, { at: 1, dir: "in", event: { type: "new.feature" } })).toBe(before);
    expect(reduceRealtime(before, { at: 1, dir: "in", event: { type: "usage.update" } })).toBe(before);
  });
});
