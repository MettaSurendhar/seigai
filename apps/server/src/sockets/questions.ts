import { presenterToServer } from "@signstage/shared";
import type { Room } from "../rooms/room";
import { emitStats, on, presenterChannel, type SignStageSocket, type SocketContext } from "./context";

/** Tells everyone in line their place, and gives the turn to the next asker when it is free. */
export function grantNextAsker(ctx: SocketContext, room: Room): void {
  const granted = room.grantNext();
  if (granted) ctx.io.to(granted).emit("hand:granted", {});
  room.handQueue.forEach((id, i) => ctx.io.to(id).emit("hand:position", { position: i + 1 }));
  emitStats(ctx, room);
}

/** Presenter controls for questions (milestone M5). */
export function registerQuestionControls(ctx: SocketContext, socket: SignStageSocket, ownRoom: () => Room | undefined): void {
  const updateQuestion = (id: string, change: { answered?: boolean; hidden?: boolean }) => {
    const room = ownRoom();
    const index = room?.questions.findIndex((q) => q.id === id) ?? -1;
    if (!room || index < 0) return;
    if (change.hidden) {
      room.questions.splice(index, 1);
      return;
    }
    const question = { ...room.questions[index]!, answered: change.answered ?? false };
    room.questions[index] = question;
    ctx.io.to(presenterChannel(room.code)).emit("question:update", question);
  };

  on(socket, "question:answered", presenterToServer["question:answered"], ({ id }) => updateQuestion(id, { answered: true }));
  on(socket, "question:hide", presenterToServer["question:hide"], ({ id }) => updateQuestion(id, { hidden: true }));

  on(socket, "questions:pause", presenterToServer["questions:pause"], ({ paused }) => {
    const room = ownRoom();
    if (!room) return;
    room.questionsPaused = paused;
    ctx.io.to([presenterChannel(room.code), `a:${room.code}`]).emit("room:state", room.state);
    if (!paused) grantNextAsker(ctx, room);
  });

  on(socket, "hand:grant", presenterToServer["hand:grant"], ({ socketId }) => {
    const room = ownRoom();
    if (!room) return;
    const previous = room.activeAskerId;
    if (!room.grant(socketId)) return;
    if (previous && previous !== socketId) ctx.io.to(previous).emit("hand:revoked", {});
    ctx.io.to(socketId).emit("hand:granted", {});
    emitStats(ctx, room);
  });

  on(socket, "hand:revoke", presenterToServer["hand:revoke"], ({ socketId }) => {
    const room = ownRoom();
    if (!room || room.activeAskerId !== socketId) return;
    room.lowerHand(socketId);
    ctx.io.to(socketId).emit("hand:revoked", {});
    grantNextAsker(ctx, room);
  });
}
