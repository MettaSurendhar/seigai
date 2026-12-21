import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../app";
import { parseConfig } from "../config";
import { MockUsage } from "../mock/signspeak";
import { SignSpeakError } from "../signspeak/client";
import { createMockServices, type SignSpeakServices } from "../signspeak";
import { JsonStore } from "../store/jsonStore";
import { tempDir } from "../store/testing";

async function startApp(signSpeak: Partial<SignSpeakServices> = {}, env: Record<string, string> = {}) {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const config = parseConfig({ PRESENTER_PASSCODE: "stage", ADMIN_PASSCODE: "admin", ...env });
  const services = createMockServices(signSpeak);
  const app = createApp({ config, store: new JsonStore(await tempDir()), signSpeak: services });
  const server = createServer(app).listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (body: unknown, passcode = "stage") =>
    fetch(`${base}/api/realtime/secret`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-presenter-passcode": passcode },
      body: JSON.stringify(body),
    });
}

describe("POST /api/realtime/secret", () => {
  it("mints a mock presenter secret with session limits", async () => {
    const post = await startApp();
    const res = await post({ purpose: "presenter" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { clientSecret: string };
    expect(body).toMatchObject({
      mode: "A",
      mock: true,
      attempts: [],
      limits: { maxSessionSeconds: 600, idleHangupSeconds: 60 },
    });
    expect(body.clientSecret).toMatch(/^s8k_cs_mock_/);
  });

  it("starts at mode C when previews are turned off", async () => {
    const post = await startApp({}, { SIGN_SPEAK_TRY_PREVIEW: "false" });
    const body = (await (await post({ purpose: "presenter" })).json()) as { mode: string };
    expect(body.mode).toBe("C");
  });

  it("needs the passcode and a valid body", async () => {
    const post = await startApp();
    expect((await post({ purpose: "presenter" }, "nope")).status).toBe(401);
    expect((await post({ purpose: "presenter", mode: "D" })).status).toBe(400);
    expect((await post({ purpose: "presenter", roomCode: "abcd" })).status).toBe(400);
    expect((await post({ purpose: "question", roomCode: "ABCD", socketId: "x" }, "")).status).toBe(403);
  });

  it("allows 10 requests a minute", async () => {
    const post = await startApp();
    for (let i = 0; i < 10; i++) expect((await post({ purpose: "presenter" })).status).toBe(200);
    const blocked = await post({ purpose: "presenter" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });

  it("keeps the quota reserve for the admin", async () => {
    const usage = new MockUsage({ usedSeconds: 5000, limitSeconds: 6000 });
    const post = await startApp({ usage });
    const res = await post({ purpose: "presenter" });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: "quota_reserve" } });
    expect((await post({ purpose: "presenter" }, "admin")).status).toBe(200);
  });

  it("does not block when usage cannot be read", async () => {
    const usage = { read: () => Promise.reject(new SignSpeakError(503, "overloaded", "Busy")) };
    const post = await startApp({ usage });
    expect((await post({ purpose: "presenter" })).status).toBe(200);
  });

  it("shows Sign-Speak's error code and message", async () => {
    const secrets = {
      mintPresenter: () => Promise.reject(new SignSpeakError(401, "invalid_api_key", "Bad key")),
      mintQuestion: () => Promise.reject(new Error("unused")),
    };
    const post = await startApp({ secrets });
    const res = await post({ purpose: "presenter" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: { code: "invalid_api_key", message: "Sign-Speak: Bad key" },
    });
  });
});
