import { Router } from "express";
import {
  realtimeSecretRequestSchema,
  type RealtimeMode,
  type RealtimeSecretResponse,
} from "@signstage/shared";
import type { Config } from "../config";
import { sendError } from "../http";
import { logger } from "../logger";
import { passcodeRole } from "../middleware/passcode";
import { rateLimit } from "../middleware/rateLimit";
import { SignSpeakError } from "../signspeak/client";
import type { RoomHub } from "../rooms/roomHub";
import type { SignSpeakServices } from "../signspeak";

type Deps = { config: Config; signSpeak: SignSpeakServices; hub: RoomHub };

/** A question gets one short session: about 60 s of talking plus connecting. */
const QUESTION_LIMITS = { maxSessionSeconds: 75, idleHangupSeconds: 45 };

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Refuses new live sessions when the quota is nearly used, unless the admin asks. */
async function quotaBlocked({ config, signSpeak }: Deps): Promise<string | undefined> {
  let usage;
  try {
    usage = await signSpeak.usage.read();
  } catch (error) {
    // Do not block a talk because the usage report is unavailable.
    logger.warn("Could not read usage; allowing the session:", (error as Error).message);
    return undefined;
  }
  if (usage.limitSeconds === null) return undefined;
  const left = usage.limitSeconds - usage.usedSeconds;
  if (left >= config.QUOTA_RESERVE_SECONDS) return undefined;
  const minutes = Math.max(0, Math.floor(left / 60));
  return `Only ${minutes} Sign-Speak minutes are left, and they are kept for the demo. Use the admin passcode to go ahead.`;
}

/**
 * POST /api/realtime/secret. Presenter sessions need the passcode. Question
 * sessions need the asker to hold the turn in a live room (one at a time).
 */
export function realtimeRoutes(deps: Deps): Router {
  const { config, signSpeak, hub } = deps;
  return Router().post("/secret", rateLimit({ limit: 10, windowMs: 60_000 }), async (req, res) => {
    const parsed = realtimeSecretRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 400, "invalid_request", "The session request is not valid.");
    }
    const { purpose, mode, roomCode, socketId } = parsed.data;
    const role = passcodeRole(decode(req.get("x-presenter-passcode") ?? ""), config);

    if (purpose === "question") {
      const room = roomCode ? hub.get(roomCode) : undefined;
      const presenterMic = Boolean(role) && room?.status === "live";
      if (!presenterMic && (!room || room.status !== "live" || !socketId || room.activeAskerId !== socketId)) {
        return sendError(res, 403, "not_your_turn", "Wait until it is your turn to ask.");
      }
    } else if (!role) {
      return sendError(res, 401, "invalid_passcode", "That passcode is not right. Try again.");
    }
    if (role !== "admin") {
      const blocked = await quotaBlocked(deps);
      if (blocked) return sendError(res, 429, "quota_reserve", blocked);
    }

    try {
      let minted;
      if (purpose === "question") {
        const room = hub.get(roomCode!)!;
        const hint = [room.presentation.title, ...room.presentation.glossary].join(", ");
        minted = await signSpeak.secrets.mintQuestion(hint, { app: "signstage", purpose, room: room.code });
      } else {
        const startMode: RealtimeMode = mode === "auto" ? (config.SIGN_SPEAK_TRY_PREVIEW ? "A" : "C") : mode;
        minted = await signSpeak.secrets.mintPresenter(startMode, { app: "signstage", purpose, room: roomCode ?? "dev" });
      }
      logger.info(`Client secret minted (${purpose}, mode ${minted.mode})`);
      res.json({
        ...minted,
        mock: signSpeak.mock,
        limits:
          purpose === "question"
            ? QUESTION_LIMITS
            : { maxSessionSeconds: config.MAX_SESSION_SECONDS, idleHangupSeconds: config.IDLE_HANGUP_SECONDS },
      } satisfies RealtimeSecretResponse);
    } catch (error) {
      if (!(error instanceof SignSpeakError)) throw error;
      logger.warn(`Minting failed: ${error.code} (request ${error.requestId ?? "unknown"})`);
      sendError(res, 502, error.code, `Sign-Speak: ${error.message}`);
    }
  });
}
