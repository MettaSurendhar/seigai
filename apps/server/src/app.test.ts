import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { createApp } from "./app";
import { parseConfig } from "./config";
import { createMockServices } from "./signspeak";
import { JsonStore } from "./store/jsonStore";
import { samplePresentation, tempDir } from "./store/testing";

async function startApp(withWeb = false) {
  const dir = await tempDir();
  const store = new JsonStore(path.join(dir, "data"));
  await store.save(samplePresentation());
  const webDir = path.join(dir, "web");
  if (withWeb) {
    await mkdir(webDir);
    await writeFile(path.join(webDir, "index.html"), "<p>web app</p>");
  }
  const config = parseConfig({ PRESENTER_PASSCODE: "stage 100% ✋", ADMIN_PASSCODE: "admin" });
  const server = createServer(createApp({ config, store, webDir, signSpeak: createMockServices() })).listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (url: string, passcode?: string) =>
    fetch(base + url, { headers: passcode ? { "x-presenter-passcode": passcode } : {} });
}

describe("HTTP API", () => {
  it("reports health without a passcode, with security headers", async () => {
    const get = await startApp();
    const res = await get("/api/health");
    expect(await res.json()).toEqual({ ok: true, mock: true, ai: false });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("permissions-policy")).toContain("camera=(self)");
  });

  it("needs a device id or a passcode, and rejects a wrong passcode", async () => {
    const get = await startApp();
    expect((await get("/api/presentations")).status).toBe(400);
    expect((await get("/api/presentations", "wrong")).status).toBe(401);
  });

  it.each([encodeURIComponent("stage 100% ✋"), "admin"])("lists summaries with the %s passcode", async (passcode) => {
    const get = await startApp();
    const res = await get("/api/presentations", passcode);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      {
        id: "demo-talk",
        title: "Demo talk",
        slideCount: 6,
        dictionarySize: 1,
        updatedAt: "2026-12-22T00:00:00.000Z",
      },
    ]);
  });

  it("serves the web app for client routes but keeps API 404s as JSON", async () => {
    const get = await startApp(true);
    expect(await (await get("/p/demo-talk/live")).text()).toContain("web app");
    const missing = await get("/api/nope");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { code: "not_found" } });
  });
});
