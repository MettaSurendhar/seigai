import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RealtimeSecretResponse } from "@signstage/shared";
import { RealtimeError, type LoggedEvent, type RawEvent } from "./events";
import { RealtimeSession } from "./session";
import type { Transport } from "./transport";

const secret: RealtimeSecretResponse = {
  clientSecret: "s8k_cs_test",
  expiresAt: 0,
  iceServers: [],
  callsUrl: "mock://calls",
  mode: "C",
  attempts: [],
  mock: true,
  limits: { maxSessionSeconds: 600, idleHangupSeconds: 60 },
};

function setup(openError?: Error) {
  let emit: (e: RawEvent) => void = () => undefined;
  const transport = {
    open: vi.fn(async (_s: RealtimeSecretResponse, e: (ev: RawEvent) => void) => {
      emit = e;
      if (openError) throw openError;
    }),
    send: vi.fn(),
    close: vi.fn(async () => undefined),
    closeOnUnload: vi.fn(),
  } satisfies Transport;
  const session = new RealtimeSession({
    mode: "auto",
    mint: async () => secret,
    createTransport: () => transport,
  });
  const log: LoggedEvent[] = [];
  session.subscribe((e) => log.push(e));
  const types = () => log.map((e) => `${e.dir}:${e.event.type}`);
  return { session, transport, log, types, emit: (e: RawEvent) => emit(e) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("RealtimeSession", () => {
  it("mints, connects, logs events and sends client events with ids", async () => {
    const { session, transport, types, emit, log } = setup();
    await session.connect();
    emit({ type: "session.admitted" });
    session.startSigning();
    expect(types()).toEqual(["local:local.minted", "local:local.call_created", "in:session.admitted", "out:slr.start"]);
    expect(transport.send.mock.calls[0]?.[0]).toMatchObject({ type: "slr.start", event_id: expect.any(String) });
    expect(log.at(-1)?.event.event_id).toBe(transport.send.mock.calls[0]?.[0].event_id);
  });

  it("hangs up after the idle limit, unless there is signing", async () => {
    const { session, transport, emit, log } = setup();
    await session.connect();
    emit({ type: "session.admitted" });
    await vi.advanceTimersByTimeAsync(59_000);
    emit({ type: "sign_activity_detection.activity", state: "signing" });
    await vi.advanceTimersByTimeAsync(59_000);
    expect(transport.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(transport.close).toHaveBeenCalledOnce();
    expect(log.find((e) => e.event.type === "local.hangup")?.event.reason).toBe("idle");
    expect(session.isClosed).toBe(true);
  });

  it("hangs up at the session limit even while signing", async () => {
    const { session, transport, emit, log } = setup();
    await session.connect();
    emit({ type: "session.admitted" });
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(30_000);
      emit({ type: "slr.transcript.delta", item_id: "i", text: "x", segments: [] });
    }
    expect(transport.close).toHaveBeenCalledOnce();
    expect(log.find((e) => e.event.type === "local.hangup")?.event.reason).toBe("max_session");
  });

  it("does not run the idle timer while waiting in the queue", async () => {
    const { session, transport, emit } = setup();
    await session.connect();
    emit({ type: "session.waiting", queue_position: 3 });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(transport.close).not.toHaveBeenCalled();
    await session.hangUp();
  });

  it("hangs up once on a fatal error and ignores later events", async () => {
    const { session, transport, emit, types } = setup();
    await session.connect();
    emit({ type: "error", fatal: true, error: { code: "quota_exceeded", message: "Out" } });
    emit({ type: "session.ended", reason: "quota_exceeded" });
    await session.hangUp();
    expect(transport.close).toHaveBeenCalledOnce();
    expect(types().filter((t) => t === "in:session.ended")).toEqual([]);
  });

  it("reports connection errors with their code, then cleans up", async () => {
    const { session, transport, log } = setup(new RealtimeError("camera_blocked", "Allow the camera"));
    await session.connect();
    expect(log.map((e) => e.event)).toEqual(
      expect.arrayContaining([{ type: "local.error", code: "camera_blocked", message: "Allow the camera" }]),
    );
    expect(transport.close).toHaveBeenCalledOnce();
  });
});
