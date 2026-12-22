import { audienceToServer, type AudienceJoinAck } from "@signstage/shared";
import { parseUserAgent } from "../analytics/userAgent";
import type { Room } from "../rooms/room";
import { audienceChannel, emitStats, socketVisitor, type SignStageSocket, type SocketContext } from "./context";
import { registerAsker } from "./asker";
import { grantNextAsker } from "./questions";

/** Audience events: join a room, then listen (questions are in asker.ts). */
export function registerAudience(ctx: SocketContext, socket: SignStageSocket): void {
  const { hub } = ctx;
  const joinedRoom = (): Room | undefined =>
    socket.data.role === "audience" && socket.data.roomCode ? hub.get(socket.data.roomCode) : undefined;

  socket.on("audience:join", async (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => undefined;
    const parsed = audienceToServer["audience:join"].safeParse(payload);
    if (!parsed.success) return reply({ ok: false, error: { code: "invalid_payload", message: "Check the room code." } });
    const room = hub.get(parsed.data.roomCode);
    if (!room) {
      return reply({ ok: false, error: { code: "room_not_found", message: "No talk is using that code. Check it and try again." } });
    }
    socket.data = { role: "audience", roomCode: room.code };
    room.listeners.set(socket.id, { nickname: parsed.data.nickname || undefined, roomDevice: Boolean(parsed.data.roomDevice) });
    await socket.join(audienceChannel(room.code));
    reply({ ok: true, roomCode: room.code, state: room.state, captions: room.captions } satisfies AudienceJoinAck);
    ctx.log?.record({
      type: parsed.data.nickname === "Caption screen" ? "caption_screen_joined" : "audience_join_server",
      v: socketVisitor(socket) ?? "unknown",
      role: "audience",
      props: { mode: room.audienceMode },
      device: parseUserAgent(socket.handshake.headers["user-agent"]),
    });
    emitStats(ctx, room);
  });

  registerAsker(ctx, socket, joinedRoom);

  socket.on("disconnect", () => {
    const room = joinedRoom();
    if (!room) return;
    const wasAsking = room.activeAskerId === socket.id;
    room.removeListener(socket.id);
    if (wasAsking) grantNextAsker(ctx, room);
    else emitStats(ctx, room);
  });
}
