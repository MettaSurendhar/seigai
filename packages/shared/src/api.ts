import { z } from "zod";
import { roomCodeSchema } from "./events";

/** HTTP bodies shared by the server and the web app. */

/** Every API error looks like this. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

/**
 * Recognition modes (docs/04 §1).
 * A: continuous + sign activity detection. B: sign activity detection. C: manual start/stop.
 */
export const realtimeModeSchema = z.enum(["A", "B", "C"]);
export type RealtimeMode = z.infer<typeof realtimeModeSchema>;

export const realtimeSecretRequestSchema = z.object({
  purpose: z.enum(["presenter", "question"]),
  roomCode: roomCodeSchema.optional(),
  /** "auto" starts at A (or C when previews are off) and falls back. */
  mode: z.union([realtimeModeSchema, z.literal("auto")]).default("auto"),
  /** Questions: the asker's socket id, which must hold the turn in that room. */
  socketId: z.string().max(100).optional(),
});
export type RealtimeSecretRequest = z.input<typeof realtimeSecretRequestSchema>;

export const iceServerSchema = z.object({
  urls: z.union([z.string(), z.array(z.string())]),
  username: z.string().optional(),
  credential: z.string().optional(),
});

export const realtimeSecretResponseSchema = z.object({
  /** One-call client secret (s8k_cs_…). Never the account key. */
  clientSecret: z.string(),
  /** Unix seconds. */
  expiresAt: z.number(),
  iceServers: z.array(iceServerSchema),
  /** Where the browser POSTs its SDP offer. */
  callsUrl: z.string(),
  mode: realtimeModeSchema,
  /** Modes the account rejected before this one, with Sign-Speak's error code. */
  attempts: z.array(z.object({ mode: realtimeModeSchema, code: z.string() })),
  mock: z.boolean(),
  limits: z.object({
    maxSessionSeconds: z.number().int().positive(),
    idleHangupSeconds: z.number().int().positive(),
  }),
});
export type RealtimeSecretResponse = z.infer<typeof realtimeSecretResponseSchema>;

export const meSchema = z.object({ role: z.enum(["admin", "presenter", "visitor"]) });
export type Me = z.infer<typeof meSchema>;

export const usageSummarySchema = z.object({
  /** Input seconds used in the rolling 30-day window. */
  usedSeconds: z.number(),
  /** Null when the account has no limit. */
  limitSeconds: z.number().nullable(),
  mock: z.boolean(),
});
export type UsageSummary = z.infer<typeof usageSummarySchema>;
