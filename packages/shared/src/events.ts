import { z } from "zod";
import { idSchema, lineSchema, questionSchema } from "./models";

const empty = z.object({});
const lineId = z.string().min(1).max(200);
const text = z.string().max(4096);
const slideIndex = z.number().int().min(0);
/** Four letters, without I and O, which are easy to misread. */
export const roomCodeSchema = z.string().regex(/^[A-HJ-NP-Z]{4}$/);

export const holdModeSchema = z.enum(["queue", "drop"]);
export type HoldMode = z.infer<typeof holdModeSchema>;

/** room: the presenter's device plays the voice to the venue. personal: each phone plays it. */
export const audienceModeSchema = z.enum(["room", "personal"]);
export type AudienceMode = z.infer<typeof audienceModeSchema>;

export const presenterToServer = {
  "presenter:join": z.object({
    /** Omit to open a new room; send the old code to take it back after a reconnect. */
    roomCode: roomCodeSchema.optional(),
    presentationId: idSchema,
    /** Optional: team passcode. Without it, only the device that owns the talk can present it. */
    passcode: z.string().max(200).optional(),
  }),
  "line:final": z.object({
    id: lineId,
    rawText: text.trim().min(1),
    slideIndex,
    confidence: z.number().optional(),
  }),
  "line:drop": z.object({ id: lineId }),
  "voice:hold": z.object({ hold: z.boolean(), mode: holdModeSchema }),
  "delay:set": z.object({ sendDelayMs: z.number().int().min(0).max(3000) }),
  "slide:set": z.object({ index: slideIndex }),
  "question:answered": z.object({ id: lineId }),
  "question:hide": z.object({ id: lineId }),
  "questions:pause": z.object({ paused: z.boolean() }),
  "hand:grant": z.object({ socketId: z.string().min(1) }),
  "hand:revoke": z.object({ socketId: z.string().min(1) }),
  "session:start": empty,
  "session:end": empty,
  "room:mode": z.object({ mode: audienceModeSchema }),
  /** A question heard by the room microphone on the presenter's device. */
  "room-question:delta": z.object({ questionId: lineId, text }),
  "room-question:done": z.object({ questionId: lineId, text }),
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

export const roomStateSchema = z.object({
  status: z.enum(["live", "ended"]),
  /** False while the presenter is still in the lobby; true once they press Start presenting. */
  presenting: z.boolean(),
  /** True while the presenter's socket is connected. */
  presenterOnline: z.boolean(),
  hold: z.boolean(),
  title: z.string(),
  slideIndex,
  slideCount: z.number().int().min(0),
  /** Speech speed the presenter chose (playbackRate). */
  rate: z.number(),
  questionsPaused: z.boolean(),
  audienceMode: audienceModeSchema,
  /** When the room opened (ms since epoch), for the presenter's timer. */
  startedAt: z.number(),
});
export type RoomState = z.infer<typeof roomStateSchema>;

const errorPayload = z.object({ code: z.string(), message: z.string() });

export const serverToPresenter = {
  "line:update": lineSchema,
  "question:update": questionSchema,
  "room:stats": z.object({
    listeners: z.number().int().min(0),
    handQueueLength: z.number().int().min(0),
  }),
  "room:error": errorPayload,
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
  "slide:changed": z.object({ index: slideIndex, imageUrl: z.string().optional() }),
  "room:state": roomStateSchema,
  "hand:granted": empty,
  "hand:position": z.object({ position: z.number().int().min(1) }),
  "hand:revoked": empty,
} as const;

export type AckError = { ok: false; error: { code: string; message: string } };

export type PresenterJoinAck =
  | {
      ok: true;
      roomCode: string;
      state: RoomState;
      lines: z.infer<typeof lineSchema>[];
      questions: z.infer<typeof questionSchema>[];
      sendDelayMs: number;
      holdMode: HoldMode;
      listeners: number;
    }
  | AckError;

export type AudienceJoinAck =
  | { ok: true; roomCode: string; state: RoomState; captions: { lineId: string; text: string }[] }
  | AckError;

type Handlers<T extends Record<string, z.ZodType>> = {
  [K in keyof T]: (payload: z.infer<T[K]>) => void;
};

/** Event maps for typing Socket.IO on both sides. Join events answer with an ack. */
export type ClientToServerEvents = Omit<Handlers<typeof presenterToServer>, "presenter:join"> &
  Omit<Handlers<typeof audienceToServer>, "audience:join"> & {
    "presenter:join": (
      payload: z.infer<(typeof presenterToServer)["presenter:join"]>,
      ack: (res: PresenterJoinAck) => void,
    ) => void;
    "audience:join": (
      payload: z.infer<(typeof audienceToServer)["audience:join"]>,
      ack: (res: AudienceJoinAck) => void,
    ) => void;
  };
export type ServerToClientEvents = Handlers<typeof serverToPresenter> &
  Handlers<typeof serverToAudience>;
