import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { io as connect, type Socket } from "socket.io-client";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { AudienceJoinAck, PresenterJoinAck } from "@signstage/shared";
import { createApp } from "../app";
import { AudioStore } from "../audio/audioStore";
import { parseConfig } from "../config";
import { RoomHub } from "../rooms/roomHub";
import { createMockServices } from "../signspeak";
import { JsonStore } from "../store/jsonStore";
import { samplePresentation, tempDir } from "../store/testing";
import { attachSockets } from "./index";

async function start() {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  const config = parseConfig({ PRESENTER_PASSCODE: "stage", DEFAULT_SEND_DELAY_MS: "100" });
  const store = new JsonStore(path.join(await tempDir(), "data"));
  await store.save(samplePresentation());
  const hub = new RoomHub();
  const audio = new AudioStore();
  const signSpeak = createMockServices();
  const server = createServer(createApp({ config, store, signSpeak, hub, audio }));
  const io = attachSockets(server, { hub, store, config, signSpeak, audio });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const clients: Socket[] = [];
  onTestFinished(async () => {
    clients.forEach((c) => c.disconnect());
    await io.close();
    server.closeAllConnections();
  });
  const client = async () => {
    const socket = connect(base, { transports: ["websocket"], forceNew: true });
    clients.push(socket);
    await new Promise((resolve) => socket.once("connect", () => resolve(undefined)));
    return socket;
  };
  /** The next payload of `event` that passes `test`. */
  const next = <T>(socket: Socket, event: string, test: (payload: T) => boolean = () => true) =>
    new Promise<T>((resolve) => {
      const handler = (payload: T) => {
        if (!test(payload)) return;
        socket.off(event, handler);
        resolve(payload);
      };
      socket.on(event, handler);
    });
  return { base, client, next, hub };
}

describe("rooms over Socket.IO", () => {
  it("fixes, voices and captions a presenter line for the audience, and hold stops it", async () => {
    const { base, client, next } = await start();
    const presenter = await client();
    const joined = (await presenter.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "stage" })) as PresenterJoinAck;
    if (!joined.ok) throw new Error(joined.error.message);
    expect(joined.roomCode).toMatch(/^[A-HJ-NP-Z]{4}$/);

    const listener = await client();
    const stats = next<{ listeners: number }>(presenter, "room:stats");
    const audienceJoin = (await listener.emitWithAck("audience:join", { roomCode: joined.roomCode })) as AudienceJoinAck;
    expect(audienceJoin).toMatchObject({ ok: true, state: { status: "live", presenterOnline: true, presenting: false, title: "Demo talk" } });
    expect((await stats).listeners).toBe(1);
    // Leaving the lobby tells the audience the talk has started.
    const started = next<{ presenting: boolean }>(listener, "room:state", (st) => st.presenting);
    presenter.emit("session:start", {});
    listener.emit("session:start", {}); // ignored: only the presenter starts the talk
    expect((await started).presenting).toBe(true);

    const play = next<{ lineId: string; text: string; audioUrl: string }>(listener, "voice:play");
    const caption = next<{ text: string }>(listener, "caption");
    presenter.emit("line:final", { id: "seg_1", rawText: "we use cafka for streams", slideIndex: 0 });
    const played = await play;
    expect(played).toMatchObject({ lineId: "seg_1", text: "we use Kafka for streams" });
    expect((await caption).text).toBe("we use Kafka for streams");
    const mp3 = await fetch(base + played.audioUrl);
    expect(mp3.headers.get("content-type")).toBe("audio/mpeg");

    const stop = next(listener, "voice:stop");
    const state = next<{ hold: boolean }>(listener, "room:state");
    presenter.emit("voice:hold", { hold: true, mode: "queue" });
    await stop;
    expect((await state).hold).toBe(true);
  });

  it("rejects a wrong passcode, unknown rooms and presenter events from listeners", async () => {
    const { client, next } = await start();
    const s = await client();
    expect(await s.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "nope" })).toMatchObject({ ok: false, error: { code: "invalid_passcode" } });
    expect(await s.emitWithAck("audience:join", { roomCode: "ZZZZ" })).toMatchObject({ ok: false, error: { code: "room_not_found" } });

    const presenter = await client();
    const joined = (await presenter.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "stage" })) as Extract<PresenterJoinAck, { ok: true }>;
    const listener = await client();
    await listener.emitWithAck("audience:join", { roomCode: joined.roomCode });
    const lines: unknown[] = [];
    presenter.on("line:update", (l) => lines.push(l));
    listener.emit("line:final", { id: "x", rawText: "spoof", slideIndex: 0 });
    const error = next<{ code: string }>(presenter, "room:error");
    presenter.emit("line:final", { id: "", rawText: "", slideIndex: -1 });
    expect((await error).code).toBe("invalid_payload");
    await new Promise((r) => setTimeout(r, 200));
    expect(lines).toEqual([]);
  });

  it("lets the presenter take the room back after a reconnect, and tells listeners when it ends", async () => {
    const { client, next } = await start();
    const first = await client();
    const joined = (await first.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "stage" })) as Extract<PresenterJoinAck, { ok: true }>;
    const listener = await client();
    await listener.emitWithAck("audience:join", { roomCode: joined.roomCode });
    const offline = next<{ presenterOnline: boolean }>(listener, "room:state");
    first.disconnect();
    expect((await offline).presenterOnline).toBe(false);

    const second = await client();
    const again = (await second.emitWithAck("presenter:join", { roomCode: joined.roomCode, presentationId: "demo-talk", passcode: "stage" })) as Extract<PresenterJoinAck, { ok: true }>;
    expect(again.roomCode).toBe(joined.roomCode);
    const ended = next<{ status: string }>(listener, "room:state", (st) => st.status === "ended");
    second.emit("session:end", {});
    expect((await ended).status).toBe("ended");
  });
});

describe("audience questions", () => {
  it("grants one asker at a time, shows live text to the presenter, then passes the turn", async () => {
    const { base, client, next } = await start();
    const presenter = await client();
    const joined = (await presenter.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "stage" })) as Extract<PresenterJoinAck, { ok: true }>;
    const [ann, ben] = [await client(), await client()];
    await ann.emitWithAck("audience:join", { roomCode: joined.roomCode, nickname: "Ann" });
    await ben.emitWithAck("audience:join", { roomCode: joined.roomCode, nickname: "Ben" });

    const annGranted = next(ann, "hand:granted");
    ann.emit("hand:raise", {});
    await annGranted;
    const benPlace = next<{ position: number }>(ben, "hand:position");
    ben.emit("hand:raise", {});
    expect((await benPlace).position).toBe(1);

    // Only the asker with the turn gets a question secret.
    const secret = (body: object) =>
      fetch(`${base}/api/realtime/secret`, { method: "POST", headers: { "Content-Type": "application/json", "x-visitor-id": "11111111-2222-4333-8444-555555555555" }, body: JSON.stringify(body) });
    expect((await secret({ purpose: "question", roomCode: joined.roomCode, socketId: ben.id })).status).toBe(403);
    const annSecret = await secret({ purpose: "question", roomCode: joined.roomCode, socketId: ann.id });
    expect(annSecret.status).toBe(200);
    expect(await annSecret.json()).toMatchObject({ limits: { maxSessionSeconds: 75 } });

    const live = next<{ text: string; final: boolean; askerName?: string }>(presenter, "question:update");
    ann.emit("question:delta", { questionId: "q1", text: "how do you" });
    expect(await live).toMatchObject({ text: "how do you", final: false, askerName: "Ann" });
    ben.emit("question:delta", { questionId: "q2", text: "sneaky" });

    const done = next<{ text: string; final: boolean }>(presenter, "question:update", (q) => q.final);
    const benGranted = next(ben, "hand:granted");
    ann.emit("question:done", { questionId: "q1", text: "how do you scale kafka" });
    expect(await done).toMatchObject({ text: "How do you scale kafka?", final: true });
    await benGranted;

    const answered = next<{ answered: boolean }>(presenter, "question:update", (q) => q.answered);
    presenter.emit("question:answered", { id: "q1" });
    expect((await answered).answered).toBe(true);
  });
});

describe("room speakers mode", () => {
  it("plays the voice on the presenter's device and takes room-microphone questions", async () => {
    const { base, client, next } = await start();
    const presenter = await client();
    const joined = (await presenter.emitWithAck("presenter:join", { presentationId: "demo-talk", passcode: "stage" })) as Extract<PresenterJoinAck, { ok: true }>;
    expect(joined.state).toMatchObject({ audienceMode: "personal", startedAt: expect.any(Number) });

    const modeState = next<{ audienceMode: string }>(presenter, "room:state", (s) => s.audienceMode === "room");
    presenter.emit("room:mode", { mode: "room" });
    await modeState;

    const play = next<{ text: string }>(presenter, "voice:play");
    presenter.emit("line:final", { id: "r1", rawText: "we use cafka", slideIndex: 0 });
    expect((await play).text).toBe("we use Kafka");

    const res = await fetch(`${base}/api/realtime/secret`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-presenter-passcode": "stage" },
      body: JSON.stringify({ purpose: "question", roomCode: joined.roomCode }),
    });
    expect(res.status).toBe(200);

    const done = next<{ text: string; askerName: string; final: boolean }>(presenter, "question:update", (q) => q.final);
    presenter.emit("room-question:delta", { questionId: "m1", text: "what is the" });
    presenter.emit("room-question:done", { questionId: "m1", text: "what is the latency" });
    expect(await done).toMatchObject({ text: "What is the latency?", askerName: "Room microphone" });
  });

  it("tells the app which passcode signed in", async () => {
    const { base } = await start();
    const me = await fetch(`${base}/api/me`, { headers: { "x-presenter-passcode": "stage" } });
    expect(await me.json()).toEqual({ role: "presenter" });
  });
});
