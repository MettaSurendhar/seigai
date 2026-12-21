import { serverEventSchema, type LoggedEvent, type Segment } from "./events";

export type RealtimeStatus = "idle" | "connecting" | "waiting" | "live" | "ended";

export type RealtimeState = {
  status: RealtimeStatus;
  mode?: string;
  mock?: boolean;
  /** Modes refused before this one, with Sign-Speak's error code. */
  refused: { mode: string; code: string }[];
  queuePosition: number | null;
  usageSeconds: number;
  /** From sign activity detection. */
  signing: boolean;
  /** Between slr.started and slr.stopped. */
  recognizing: boolean;
  /** Latest delta: text so far and its segments. */
  preview: { text: string; segments: Segment[] };
  /** Finished utterances. */
  transcripts: { itemId: string; text: string; confidence: number | null }[];
  endedReason?: string;
  error?: { code: string; message: string };
};

export const initialRealtimeState: RealtimeState = {
  status: "idle",
  refused: [],
  queuePosition: null,
  usageSeconds: 0,
  signing: false,
  recognizing: false,
  preview: { text: "", segments: [] },
  transcripts: [],
};

/** Folds one logged event into what the screen shows. */
export function reduceRealtime(state: RealtimeState, { dir, event }: LoggedEvent): RealtimeState {
  if (dir === "local") {
    switch (event.type) {
      case "local.minted":
        return {
          ...initialRealtimeState,
          status: "connecting",
          mode: String(event.mode),
          mock: Boolean(event.mock),
          refused: (event.attempts as RealtimeState["refused"]) ?? [],
        };
      case "local.error":
        return { ...state, error: { code: String(event.code), message: String(event.message) } };
      case "local.hangup":
        // Our own hang-up reason (idle, max_session, fatal_error…) unless Sign-Speak gave one.
        return {
          ...state,
          endedReason: state.endedReason ?? (event.reason === "user" ? "hung_up" : String(event.reason)),
        };
      case "local.closed":
        return {
          ...state,
          status: "ended",
          signing: false,
          recognizing: false,
          endedReason: state.endedReason ?? "hung_up",
        };
      default:
        return state;
    }
  }
  if (dir !== "in") return state;

  const parsed = serverEventSchema.safeParse(event);
  if (!parsed.success) return state;
  const e = parsed.data;
  switch (e.type) {
    case "session.created":
      return state;
    case "session.waiting":
      return {
        ...state,
        status: "waiting",
        queuePosition: e.queue_position ?? e.session?.queue_position ?? null,
      };
    case "session.admitted":
      return { ...state, status: "live", queuePosition: null };
    case "session.ended":
      return { ...state, status: "ended", endedReason: e.reason, signing: false, recognizing: false };
    case "error":
      return { ...state, error: { code: e.error.code, message: e.error.message } };
    case "usage.update":
      return { ...state, usageSeconds: e.usage.input_seconds };
    case "slr.started":
      return { ...state, recognizing: true };
    case "slr.stopped":
      return { ...state, recognizing: false };
    case "slr.transcript.delta":
      return { ...state, preview: { text: e.text, segments: e.segments } };
    case "slr.transcript.done":
      return {
        ...state,
        preview: { text: "", segments: [] },
        transcripts: [
          ...state.transcripts,
          { itemId: e.item_id, text: e.text, confidence: e.confidence ?? null },
        ],
      };
    case "sign_activity_detection.activity":
      return { ...state, signing: e.state === "signing" };
    default:
      return state;
  }
}
