import { presenterToServer, type PresenterJoinAck } from "@signstage/shared";
import { mp3DurationMs } from "../audio/mp3Duration";
import { logger } from "../logger";
import { parseUserAgent } from "../analytics/userAgent";
import { passcodeRole } from "../middleware/passcode";
import { fixLine } from "../pipeline/fixLine";
import type { VoiceQueueDeps } from "../pipeline/voiceQueue";
import type { Room } from "../rooms/room";
import {
  audienceChannel,
  broadcastState,
  emitStats,
  on,
  presenterChannel,
  socketVisitor,
  type SignStageSocket,
  type SocketContext,
} from "./context";
import { grantNextAsker, registerQuestionControls } from "./questions";

const PRESENTATION_MAX_AGE_MS = 5000;

function queueDeps(ctx: SocketContext, code: string): VoiceQueueDeps {
  const { io, hub, signSpeak, audio } = ctx;
  const room = () => hub.get(code);
  return {
    synthesize: async (text) => {
      const voice = room()?.presentation.voice;
      if (!voice) throw new Error("Room closed");
      const { mp3 } = await signSpeak.tts.synthesize(text, voice);
      return { mp3, durationMs: mp3DurationMs(mp3) };
    },
    onLine: (line) => io.to(presenterChannel(code)).emit("line:update", line),
    onPlay: (line, mp3) => {
      const audioUrl = `/api/audio/${audio.put(mp3)}`;
      const play = { lineId: line.id, text: line.text, audioUrl, mime: "audio/mpeg" as const };
      io.to(audienceChannel(code)).emit("voice:play", play);
      // Room speakers: the presenter's device is the one that plays to the venue.
      if (room()?.audienceMode === "room") io.to(presenterChannel(code)).emit("voice:play", play);
      io.to(audienceChannel(code)).emit("caption", { lineId: line.id, text: line.text });
      const r = room();
      r?.addCaption(line.id, line.text);
      ctx.log?.record({ type: "line_voiced", v: r?.presentation.ownerId ?? "team", role: "presenter", props: { listeners: r?.listeners.size ?? 0, mode: r?.audienceMode ?? "personal" } });
    },
    onStop: () => io.to([audienceChannel(code), presenterChannel(code)]).emit("voice:stop", {}),
    onError: (errorCode, message) => io.to(presenterChannel(code)).emit("room:error", { code: errorCode, message }),
    rate: () => room()?.presentation.voice.rate ?? 1,
  };
}

/** Presenter events. Everything after join needs the socket that owns the room. */
export function registerPresenter(ctx: SocketContext, socket: SignStageSocket): void {
  const { hub, store, config } = ctx;
  const ownRoom = (): Room | undefined => {
    const room = socket.data.roomCode ? hub.get(socket.data.roomCode) : undefined;
    return room && socket.data.role === "presenter" && room.presenterSocketId === socket.id ? room : undefined;
  };

  socket.on("presenter:join", async (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => undefined;
    const fail = (code: string, message: string) => reply({ ok: false, error: { code, message } });
    const parsed = presenterToServer["presenter:join"].safeParse(payload);
    if (!parsed.success) return fail("invalid_payload", "The join request is not valid.");
    const { roomCode, presentationId, passcode } = parsed.data;
    const role = passcode ? passcodeRole(passcode, config) : undefined;
    if (passcode && !role) return fail("invalid_passcode", "That passcode is not right.");
    const visitor = socketVisitor(socket);
    const presentation = await store.get(presentationId);
    // Passcode holders present team talks; a device presents the talks it owns.
    const allowed = presentation && (role === "admin" || (role === "presenter" && !presentation.ownerId) || (!!visitor && presentation.ownerId === visitor));
    if (!presentation || !allowed) return fail("not_found", "That presentation does not exist.");

    let room = roomCode ? hub.get(roomCode) : undefined;
    if (!room || room.status !== "live" || room.presentation.id !== presentationId) {
      room = hub.create(presentation, (code) => queueDeps(ctx, code), config.DEFAULT_SEND_DELAY_MS);
      logger.info(`Room ${room.code} opened`);
      ctx.llm?.fixer.warm?.(); // so the first signed line is not slowed by a cold model
      ctx.log?.record({ type: "room_opened", v: visitor ?? "team", role: "presenter", device: parseUserAgent(socket.handshake.headers["user-agent"]) });
    } else {
      room.refresh(presentation);
    }
    if (room.presenterSocketId && room.presenterSocketId !== socket.id) {
      ctx.io.sockets.sockets.get(room.presenterSocketId)?.disconnect(true);
    }
    room.presenterSocketId = socket.id;
    room.presenterLeftAt = undefined;
    socket.data = { role: "presenter", roomCode: room.code };
    await socket.join(presenterChannel(room.code));
    broadcastState(ctx, room);
    reply({
      ok: true,
      roomCode: room.code,
      state: room.state,
      lines: room.queue.lines,
      questions: room.questions,
      sendDelayMs: room.queue.sendDelayMs,
      holdMode: room.holdMode,
      listeners: room.listeners.size,
    } satisfies PresenterJoinAck);
    emitStats(ctx, room);
  });

  on(socket, "line:final", presenterToServer["line:final"], async ({ id, rawText, slideIndex, confidence }) => {
    const room = ownRoom();
    if (!room || room.status !== "live" || room.queue.has(id)) return;
    if (room.isStale(PRESENTATION_MAX_AGE_MS)) {
      const fresh = await store.get(room.presentation.id);
      if (fresh) room.refresh(fresh);
    }
    const previous = room.captions.slice(-2).map((c) => c.text);
    const fixed = await fixLine(rawText, room.presentation, slideIndex, ctx.llm, previous);
    if (room.queue.has(id)) return; // the same line arrived twice while the AI step ran
    room.queue.add({ id, rawText, text: fixed.text, changes: fixed.changes, slideIndex, confidence, createdAt: Date.now() });
  });

  on(socket, "line:drop", presenterToServer["line:drop"], ({ id }) => {
    ownRoom()?.queue.drop(id);
  });

  on(socket, "voice:hold", presenterToServer["voice:hold"], ({ hold, mode }) => {
    const room = ownRoom();
    if (!room) return;
    room.queue.setHold(hold, mode);
    broadcastState(ctx, room);
  });

  on(socket, "delay:set", presenterToServer["delay:set"], ({ sendDelayMs }) => {
    const room = ownRoom();
    if (room) room.queue.sendDelayMs = sendDelayMs;
  });

  on(socket, "slide:set", presenterToServer["slide:set"], ({ index }) => {
    const room = ownRoom();
    if (!room) return;
    const last = Math.max(0, room.presentation.slides.length - 1);
    room.slideIndex = Math.min(index, last);
    const slide = room.presentation.slides[room.slideIndex];
    ctx.io.to(audienceChannel(room.code)).emit("slide:changed", {
      index: room.slideIndex,
      imageUrl: slide?.imageDataUrl ? `/api/rooms/${room.code}/slides/${room.slideIndex}` : undefined,
    });
    broadcastState(ctx, room);
  });

  on(socket, "session:start", presenterToServer["session:start"], () => {
    const room = ownRoom();
    if (!room || room.presenting) return;
    room.presenting = true;
    broadcastState(ctx, room);
  });

  on(socket, "session:end", presenterToServer["session:end"], () => {
    const room = ownRoom();
    if (!room) return;
    room.end();
    ctx.io.to(audienceChannel(room.code)).emit("voice:stop", {});
    broadcastState(ctx, room);
    logger.info(`Room ${room.code} ended`);
  });

  on(socket, "room:mode", presenterToServer["room:mode"], ({ mode }) => {
    const room = ownRoom();
    if (!room) return;
    room.audienceMode = mode;
    broadcastState(ctx, room);
  });

  registerQuestionControls(ctx, socket, ownRoom);

  socket.on("disconnect", () => {
    const room = ownRoom();
    if (!room) return;
    room.presenterSocketId = undefined;
    room.presenterLeftAt = Date.now();
    broadcastState(ctx, room);
    grantNextAsker(ctx, room);
  });
}
