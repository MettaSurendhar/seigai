import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { onTestFinished, vi } from "vitest";
import { createApp } from "../app";
import { parseConfig } from "../config";
import { createMockServices, type SignSpeakServices } from "../signspeak";
import { JsonStore } from "../store/jsonStore";
import { samplePresentation, tempDir } from "../store/testing";

/** Starts the app on a random port with mock services and the demo talk. */
export async function startTestServer(signSpeak: Partial<SignSpeakServices> = {}) {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const config = parseConfig({ PRESENTER_PASSCODE: "stage", ADMIN_PASSCODE: "admin" });
  const store = new JsonStore(path.join(await tempDir(), "data"));
  await store.save(samplePresentation());
  const services = createMockServices(signSpeak);
  const server = createServer(createApp({ config, store, signSpeak: services })).listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(base + url, {
      method,
      headers: { "x-presenter-passcode": "stage", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get("content-type") ?? "";
    const data: unknown = type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, type, data: data as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  return { call, store, services, base };
}
