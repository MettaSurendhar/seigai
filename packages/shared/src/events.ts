import { z } from "zod";
import { idSchema, lineSchema, questionSchema } from "./models";

const empty = z.object({});
const lineId = z.string().min(1).max(200);
const text = z.string().max(4096);
const slideIndex = z.number().int().min(0);
/** Four letters, without I and O, which are easy to misread. */
export const roomCodeSchema = z.string().regex(/^[A-HJ-NP-Z]{4}$/);

export const presenterToServer = {
  "presenter:join": z.object({
    roomCode: roomCodeSchema,
    presentationId: idSchema,
    passcode: z.string().min(1).max(200),
  }),
  "line:final": z.object({
    id: lineId,
    rawText: text.trim().min(1),
    slideIndex,
    confidence: z.number().optional(),
  }),
  "line:drop": z.object({ id: lineId }),
  "voice:hold": z.object({ hold: z.boolean(), mode: z.enum(["queue", "drop"]) }),
  "slide:set": z.object({ index: slideIndex }),
  "question:answered": z.object({ id: lineId }),
  "hand:grant": z.object({ socketId: z.string().min(1) }),
  "hand:revoke": z.object({ socketId: z.string().min(1) }),
  "session:end": empty,
} as const;

export const audienceToServer = {
  "audience:join": z.object({
    roomCode: roomCodeSchema,
    nickname: z.string().trim().max(40).optional(),
    roomDevice: z.boolean().optional(),
  }),
  "hand:raise": empty,
  "hand:lower": empty,
  "question:delta": z.object({ questionId: lineId, text }),
  "question:done": z.object({ questionId: lineId, text }),
  "room:event": z.object({
    type: z.enum(["laughter", "applause", "music"]),
    confidence: z.number(),
  }),
} as const;

export const serverToPresenter = {
  "line:update": lineSchema,
  "question:update": questionSchema,
  "room:stats": z.object({
    listeners: z.number().int().min(0),
    handQueueLength: z.number().int().min(0),
  }),
} as const;

export const serverToAudience = {
  "voice:play": z
    .object({
      lineId,
      text,
      audioUrl: z.string().optional(),
      audioBase64: z.string().optional(),
      mime: z.literal("audio/mpeg"),
    })
    .refine((p) => Boolean(p.audioUrl) !== Boolean(p.audioBase64), {
      message: "Send exactly one of audioUrl or audioBase64",
    }),
  "voice:stop": empty,
  caption: z.object({ lineId, text }),
  "slide:changed": z.object({ index: slideIndex, imageDataUrl: z.string().optional() }),
  "hand:granted": empty,
  "hand:position": z.object({ position: z.number().int().min(1) }),
} as const;

type Handlers<T extends Record<string, z.ZodType>> = {
  [K in keyof T]: (payload: z.infer<T[K]>) => void;
};

/** Event maps for typing Socket.IO on both sides. */
export type ClientToServerEvents = Handlers<typeof presenterToServer> &
  Handlers<typeof audienceToServer>;
export type ServerToClientEvents = Handlers<typeof serverToPresenter> &
  Handlers<typeof serverToAudience>;
