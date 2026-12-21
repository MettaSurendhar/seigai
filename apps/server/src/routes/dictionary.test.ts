import { describe, expect, it } from "vitest";
import { MockFeedback } from "../mock/signspeak";
import { startTestServer } from "./testServer";

describe("dictionary API", () => {
  it("learns from a correction, sends feedback, and the fix then uses the rule", async () => {
    const feedback = new MockFeedback();
    const { call } = await startTestServer({ feedback });
    const created = await call("POST", "/api/presentations", { title: "Fresh" });
    const id = created.data.id as string;

    const before = await call("POST", `/api/presentations/${id}/fix`, { rawText: "we use cafka", slideIndex: 0 });
    expect(before.data).toEqual({ text: "we use cafka", changes: [] });

    const learned = await call("POST", `/api/presentations/${id}/dictionary/learn`, {
      rawText: "we use cafka",
      correctedText: "we use Kafka",
      segmentId: "seg_1",
    });
    expect(learned.data.learned).toMatchObject([{ heard: "cafka", meant: "Kafka", enabled: true }]);
    expect(feedback.sent).toEqual([{ segmentId: "seg_1", correction: "we use Kafka" }]);

    const after = await call("POST", `/api/presentations/${id}/fix`, { rawText: "cafka is fast", slideIndex: 0 });
    expect(after.data).toEqual({
      text: "Kafka is fast",
      changes: [{ from: "cafka", to: "Kafka", reason: "dictionary" }],
    });
  });

  it("adds, edits, toggles and deletes rules", async () => {
    const { call } = await startTestServer();
    const added = await call("POST", "/api/presentations/demo-talk/dictionary", { heard: "Graph Anna!", meant: "Grafana" });
    expect(added.data).toMatchObject({ heard: "graph anna", meant: "Grafana", source: "manual", enabled: true });
    const entryId = added.data.id as string;

    const off = await call("PATCH", `/api/presentations/demo-talk/dictionary/${entryId}`, { enabled: false });
    expect(off.data.enabled).toBe(false);
    expect((await call("PATCH", "/api/presentations/demo-talk/dictionary/nope", { enabled: true })).status).toBe(404);

    expect((await call("DELETE", `/api/presentations/demo-talk/dictionary/${entryId}`)).status).toBe(204);
    expect((await call("DELETE", `/api/presentations/demo-talk/dictionary/${entryId}`)).status).toBe(404);
  });

  it("keeps every rule when corrections arrive at the same time", async () => {
    const { call } = await startTestServer();
    const words = ["alpha", "bravo", "charlie", "delta", "echo"];
    await Promise.all(
      words.map((w) =>
        call("POST", "/api/presentations/demo-talk/dictionary/learn", {
          rawText: `we use ${w}x`,
          correctedText: `we use ${w.toUpperCase()}Z`,
        }),
      ),
    );
    const final = await call("GET", "/api/presentations/demo-talk");
    expect(final.data.dictionary).toHaveLength(1 + words.length);
  });
});

describe("voice preview", () => {
  it("returns an MP3 and validates the request", async () => {
    const { call } = await startTestServer();
    const voice = { provider: "signspeak", gender: "female", tone: "warm", rate: 1 };
    const res = await call("POST", "/api/voice/preview", { voice, text: "Hello" });
    expect(res.status).toBe(200);
    expect(res.type).toContain("audio/mpeg");
    expect([...(res.data as Buffer).subarray(0, 2)]).toEqual([0xff, 0xfb]);
    expect((await call("POST", "/api/voice/preview", { voice, text: "x".repeat(201) })).status).toBe(400);
  });
});
