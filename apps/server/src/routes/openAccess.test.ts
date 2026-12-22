import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { EventLog } from "../analytics/eventLog";
import { createApp } from "../app";
import { parseConfig } from "../config";
import { createMockServices } from "../signspeak";
import { JsonStore } from "../store/jsonStore";
import { samplePresentation, tempDir } from "../store/testing";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";

async function start({ realMode = false } = {}) {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const dir = await tempDir();
  const config = parseConfig({ ADMIN_PASSCODE: "admin", VISITOR_SESSIONS_PER_DAY: "2" });
  const store = new JsonStore(path.join(dir, "data"));
  await store.save(samplePresentation());
  const log = new EventLog(path.join(dir, "usage"));
  // realMode: limits apply (they are skipped in mock mode); secrets stay fake.
  const signSpeak = createMockServices(realMode ? { mock: false } : {});
  const server = createServer(createApp({ config, store, signSpeak, log })).listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, url: string, who: { device?: string; passcode?: string }, body?: unknown) => {
    const headers: Record<string, string> = {};
    if (who.device) headers["x-visitor-id"] = who.device;
    if (who.passcode) headers["x-presenter-passcode"] = who.passcode;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, data: text ? (JSON.parse(text) as any) : undefined }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  return { call, log };
}

describe("open access (no sign-in)", () => {
  it("gives each device its own copy of the demo, once", async () => {
    const { call } = await start();
    const first = await call("GET", "/api/presentations", { device: A });
    expect(first.data).toHaveLength(1);
    expect(first.data[0]).toMatchObject({ title: "Demo talk", slideCount: 6 });
    expect(first.data[0].id).not.toBe("demo-talk");
    expect((await call("GET", "/api/presentations", { device: A })).data).toHaveLength(1);
  });

  it("keeps devices apart and protects the demo template", async () => {
    const { call } = await start();
    const created = await call("POST", "/api/presentations", { device: A }, { title: "Mine" });
    expect(created.data.ownerId).toBe(A);
    expect((await call("GET", `/api/presentations/${created.data.id}`, { device: B })).status).toBe(404);
    expect((await call("DELETE", `/api/presentations/${created.data.id}`, { device: B })).status).toBe(404);
    expect((await call("GET", "/api/presentations/demo-talk", { device: A })).status).toBe(404);
    const listB = await call("GET", "/api/presentations", { device: B });
    expect(listB.data.map((p: { title: string }) => p.title)).toEqual(["Demo talk"]);
    // The admin sees team talks (the template), not devices' talks.
    expect((await call("GET", "/api/presentations", { passcode: "admin" })).data.map((p: { id: string }) => p.id)).toEqual(["demo-talk"]);
  });

  it("limits live sessions per device per day when using real minutes", async () => {
    const { call } = await start({ realMode: true });
    const mint = (who: { device?: string; passcode?: string }) => call("POST", "/api/realtime/secret", who, { purpose: "presenter" });
    expect((await mint({ device: A })).status).toBe(200);
    const second = await mint({ device: A });
    expect(second.data.limits.maxSessionSeconds).toBe(180);
    const third = await mint({ device: A });
    expect(third.status).toBe(429);
    expect(third.data.error.code).toBe("daily_limit");
    expect((await mint({ device: B })).status).toBe(200);
    expect((await mint({ passcode: "admin" })).data.limits.maxSessionSeconds).toBe(600);
  });

  it("records anonymous usage and shows the summary only to the admin", async () => {
    const { call, log } = await start();
    const batch = { sessionId: "cccccccc-0000-4000-8000-000000000003", role: "presenter", screen: "1440x900", lang: "en-US", tz: "Asia/Kolkata", events: [{ type: "page_view", t: Date.now() }, { type: "live_start", t: Date.now() }] };
    expect((await call("POST", "/api/usage-events", { device: A }, batch)).status).toBe(204);
    expect((await call("POST", "/api/usage-events", { device: A }, { ...batch, events: [{ type: "made_up", t: 1 }] })).status).toBe(400);
    await log.flush();
    expect((await call("GET", "/api/analytics/summary", { device: A })).status).toBe(401);
    const summary = await call("GET", "/api/analytics/summary?days=7", { passcode: "admin" });
    expect(summary.data.totals).toMatchObject({ devices: 1, presenters: 1, events: 2 });
    expect(summary.data.features).toEqual([{ name: "live_start", events: 1, devices: 1 }]);
    const stored = await log.read();
    expect(stored[0]?.device).toMatchObject({ screen: "1440x900", tz: "Asia/Kolkata" });
    expect(JSON.stringify(stored)).not.toMatch(/127\.0\.0\.1/);
  });
});
