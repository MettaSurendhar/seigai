import type { Server, Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@signstage/shared";
import type { z } from "zod";
import type { EventLog } from "../analytics/eventLog";
import type { AudioStore } from "../audio/audioStore";
import type { Config } from "../config";
import type { LlmOptions } from "../pipeline/fixLine";
import type { Room } from "../rooms/room";
import type { RoomHub } from "../rooms/roomHub";
import type { SignSpeakServices } from "../signspeak";
import type { PresentationStore } from "../store/jsonStore";

export type SocketData = { role?: "presenter" | "audience"; roomCode?: string };
export type SignStageServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
export type SignStageSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export type SocketContext = {
  io: SignStageServer;
  hub: RoomHub;
  store: PresentationStore;
  config: Config;
  signSpeak: SignSpeakServices;
  audio: AudioStore;
  /** Stage 3 of the context fixer, when CONTEXT_LLM_ENABLED. */
  llm?: LlmOptions;
  log?: EventLog;
};

/** Anonymous device id from the socket handshake (or undefined). */
export function socketVisitor(socket: SignStageSocket): string | undefined {
  const raw = (socket.handshake.auth as { visitorId?: unknown } | undefined)?.visitorId;
  return typeof raw === "string" && /^[0-9a-f-]{36}$/i.test(raw) ? raw.toLowerCase() : undefined;
}

export const presenterChannel = (code: string) => `p:${code}`;
export const audienceChannel = (code: string) => `a:${code}`;

/** Sends the room state to everyone in the room. */
export function broadcastState({ io }: SocketContext, room: Room): void {
  io.to([presenterChannel(room.code), audienceChannel(room.code)]).emit("room:state", room.state);
}

export function emitStats({ io }: SocketContext, room: Room): void {
  io.to(presenterChannel(room.code)).emit("room:stats", {
    listeners: room.listeners.size,
    handQueueLength: room.handQueue.length,
  });
}

/** Registers a handler whose payload is checked with zod; bad payloads get a room:error. */
export function on<S extends z.ZodType>(
  socket: SignStageSocket,
  event: string,
  schema: S,
  handler: (payload: z.infer<S>) => void | Promise<void>,
): void {
  (socket as unknown as Socket).on(event, async (payload: unknown) => {
    const parsed = schema.safeParse(payload ?? {});
    if (!parsed.success) {
      socket.emit("room:error", { code: "invalid_payload", message: `Ignored a malformed ${event} message.` });
      return;
    }
    try {
      await handler(parsed.data);
    } catch (error) {
      socket.emit("room:error", { code: "internal_error", message: "Something went wrong on the server." });
      console.error("[signstage]", `${event} failed:`, error);
    }
  });
}
