import { audienceToServer, type Question } from "@signstage/shared";
import { punctuate } from "../pipeline/punctuate";
import type { Room } from "../rooms/room";
import { on, presenterChannel, type SignStageSocket, type SocketContext } from "./context";
import { grantNextAsker } from "./questions";

const MAX_QUESTIONS = 100;

/** Raise hand, then send the question as live text. Only the asker holding the turn may talk. */
export function registerAsker(ctx: SocketContext, socket: SignStageSocket, joinedRoom: () => Room | undefined): void {
  const owners = new Map<string, string>();

  on(socket, "hand:raise", audienceToServer["hand:raise"], () => {
    const room = joinedRoom();
    if (!room || room.status !== "live") return;
    room.raiseHand(socket.id);
    grantNextAsker(ctx, room);
  });

  on(socket, "hand:lower", audienceToServer["hand:lower"], () => {
    const room = joinedRoom();
    if (!room) return;
    room.lowerHand(socket.id);
    grantNextAsker(ctx, room);
  });

  const update = (questionId: string, text: string, final: boolean) => {
    const room = joinedRoom();
    if (!room || room.activeAskerId !== socket.id) return;
    const owner = owners.get(questionId);
    if (owner && owner !== socket.id) return;
    let question = room.questions.find((q) => q.id === questionId);
    if (!question) {
      if (room.questions.length >= MAX_QUESTIONS) room.questions.shift();
      question = {
        id: questionId,
        askerName: room.listeners.get(socket.id)?.nickname,
        text: "",
        final: false,
        tags: [],
        answered: false,
        createdAt: Date.now(),
      } satisfies Question;
      room.questions.push(question);
      owners.set(questionId, socket.id);
    }
    question.text = final ? punctuate(text) : text.trim();
    question.final = final;
    ctx.io.to(presenterChannel(room.code)).emit("question:update", { ...question });
    if (final) {
      ctx.log?.record({ type: "question_received", v: room.presentation.ownerId ?? "team", props: { from: "audience" } });
      // The question is in: the turn passes to the next person.
      room.lowerHand(socket.id);
      grantNextAsker(ctx, room);
    }
  };

  on(socket, "question:delta", audienceToServer["question:delta"], ({ questionId, text }) => update(questionId, text, false));
  on(socket, "question:done", audienceToServer["question:done"], ({ questionId, text }) => {
    if (text.trim()) update(questionId, text, true);
    else {
      const room = joinedRoom();
      if (room?.activeAskerId === socket.id) {
        room.lowerHand(socket.id);
        grantNextAsker(ctx, room);
      }
    }
  });
}
