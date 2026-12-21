import { z } from "zod";
import { realtimeModeSchema } from "@signstage/shared";

/**
 * Sign-Speak data channel events (docs/03). Only the fields we use are checked;
 * unknown events are still logged.
 */
const segmentSchema = z.object({
  id: z.string(),
  start: z.number().optional(),
  end: z.number().optional(),
  text: z.string(),
  /** Only in continuous mode. */
  status: z.enum(["tentative", "finalizing", "final"]).optional(),
});
export type Segment = z.infer<typeof segmentSchema>;

const sessionInfo = z.object({ id: z.string().optional(), status: z.string().optional() }).optional();

export const serverEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session.created"), session: sessionInfo }),
  z.object({
    type: z.literal("session.waiting"),
    queue_position: z.number().nullable().optional(),
    // The docs show both places; accept either.
    session: z.object({ queue_position: z.number().nullable().optional() }).optional(),
  }),
  z.object({ type: z.literal("session.admitted"), session: sessionInfo }),
  z.object({ type: z.literal("session.ended"), reason: z.string() }),
  z.object({
    type: z.literal("error"),
    fatal: z.boolean().optional(),
    error: z.object({ code: z.string(), message: z.string() }),
  }),
  z.object({ type: z.literal("usage.update"), usage: z.object({ input_seconds: z.number() }) }),
  z.object({ type: z.literal("slr.started") }),
  z.object({ type: z.literal("slr.stopped") }),
  z.object({
    type: z.literal("slr.transcript.delta"),
    item_id: z.string(),
    text: z.string(),
    segments: z.array(segmentSchema).default([]),
  }),
  z.object({
    type: z.literal("slr.transcript.done"),
    item_id: z.string(),
    text: z.string(),
    segments: z.array(segmentSchema).default([]),
    confidence: z.number().nullable().optional(),
  }),
  z.object({
    type: z.literal("sign_activity_detection.activity"),
    state: z.enum(["signing", "idle"]),
  }),
  z.object({ type: z.literal("asr.transcript.delta"), item_id: z.string(), text: z.string() }),
  z.object({ type: z.literal("asr.transcript.done"), item_id: z.string(), text: z.string() }),
  z.object({ type: z.literal("asr.muted") }),
  z.object({ type: z.literal("asr.unmuted") }),
]);
export type ServerEvent = z.infer<typeof serverEventSchema>;

/** Events we make ourselves, so the log tells the whole story. */
export type LocalEvent =
  | { type: "local.minted"; mode: string; mock: boolean; attempts: { mode: string; code: string }[] }
  | { type: "local.call_created" }
  | { type: "local.error"; code: string; message: string }
  | { type: "local.hangup"; reason: HangUpReason }
  | { type: "local.closed" };

export type HangUpReason = "user" | "max_session" | "idle" | "page_closed" | "fatal_error" | "ended";

export type RawEvent = { type: string } & Record<string, unknown>;

export const loggedEventSchema = z.object({
  /** Milliseconds since connect was pressed. */
  at: z.number().min(0),
  /** in: from Sign-Speak, out: sent by us, local: our own bookkeeping. */
  dir: z.enum(["in", "out", "local"]),
  event: z.looseObject({ type: z.string() }),
});
export type LoggedEvent = z.infer<typeof loggedEventSchema>;

/** An event log saved from the dev page, also used as a mock fixture. */
export const fixtureSchema = z.object({
  name: z.string(),
  description: z.string(),
  /** True when written by hand rather than recorded from a real session. */
  synthetic: z.boolean(),
  mode: realtimeModeSchema,
  events: z.array(loggedEventSchema),
});
export type Fixture = z.infer<typeof fixtureSchema>;

/** An error with a code the UI can show. */
export class RealtimeError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
