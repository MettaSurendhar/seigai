import { describe, expect, it } from "vitest";
import { startTestServer } from "./testServer";

const tinyJpeg = "data:image/jpeg;base64,/9j/4AAQ";

describe("presentations API", () => {
  it("creates, reads, updates and deletes", async () => {
    const { call } = await startTestServer();
    const created = await call("POST", "/api/presentations", { title: "  My talk " });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ title: "My talk", slides: [], voice: { provider: "signspeak" } });
    const id = created.data.id as string;

    const patched = await call("PATCH", `/api/presentations/${id}`, {
      script: "Hello",
      glossary: ["Kafka"],
      voice: { provider: "signspeak", gender: "male", tone: "calm", rate: 1.2 },
    });
    expect(patched.data).toMatchObject({ script: "Hello", glossary: ["Kafka"], voice: { gender: "male" } });
    expect((await call("GET", `/api/presentations/${id}`)).data.script).toBe("Hello");

    expect((await call("DELETE", `/api/presentations/${id}`)).status).toBe(204);
    expect((await call("GET", `/api/presentations/${id}`)).status).toBe(404);
  });

  it("rejects bad input", async () => {
    const { call } = await startTestServer();
    expect((await call("POST", "/api/presentations", { title: " " })).status).toBe(400);
    expect((await call("PATCH", "/api/presentations/demo-talk", { id: "other" })).status).toBe(400);
    expect((await call("PATCH", "/api/presentations/demo-talk", { voice: { rate: 3 } })).status).toBe(400);
    expect((await call("GET", "/api/presentations/..%2Fsecret")).status).toBe(404);
  });

  it("saves slides, renumbering them, and suggests glossary terms", async () => {
    const { call } = await startTestServer();
    const res = await call("PUT", "/api/presentations/demo-talk/slides", {
      slides: [
        { index: 7, text: "Grafana and Kafka", imageDataUrl: tinyJpeg },
        { index: 9, text: "Terraform plans" },
      ],
    });
    expect(res.data.slides.map((s: { index: number }) => s.index)).toEqual([0, 1]);
    const suggestions = await call("GET", "/api/presentations/demo-talk/glossary/suggestions");
    // The demo glossary already has Kafka and Grafana.
    expect(suggestions.data).toEqual({ suggestions: ["Terraform"] });
  });

  it("refuses slide images that are not image data URLs", async () => {
    const { call } = await startTestServer();
    const res = await call("PUT", "/api/presentations/demo-talk/slides", {
      slides: [{ index: 0, text: "x", imageDataUrl: "https://evil.test/a.png" }],
    });
    expect(res.status).toBe(400);
  });
});
