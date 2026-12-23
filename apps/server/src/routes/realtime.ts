import { Router } from "express";
import { realtimeSecretRequestSchema, type RealtimeMode, type RealtimeSecretResponse } from "@signstage/shared";
import type { UsageLog } from "../analytics/eventLog";
import type { Config } from "../config";
import { sendError } from "../http";
import type { DailyLimits } from "../limits/dailyLimits";
import { logger } from "../logger";
import { roleOf, visitorOf } from "../middleware/passcode";
import { rateLimit } from "../middleware/rateLimit";
import type { RoomHub } from "../rooms/roomHub";
import { SignSpeakError } from "../signspeak/client";
import type { SignSpeakServices } from "../signspeak";

type Deps = { config: Config; signSpeak: SignSpeakServices; hub: RoomHub; limits: DailyLimits; log?: UsageLog };

/** A question gets one short session: about 60 s of talking plus connecting. */
const QUESTION_LIMITS = { maxSessionSeconds: 75, idleHangupSeconds: 45 };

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
 * POST /api/realtime/secret. Anyone may start a session on their own talk, within the
 * daily limits for anonymous devices. Audience questions need the asker to hold the turn.
 */
export function realtimeRoutes(deps: Deps): Router {
  const { config, signSpeak, hub, limits, log } = deps;
  return Router().post("/secret", rateLimit({ limit: 10, windowMs: 60_000 }), async (req, res) => {
    const parsed = realtimeSecretRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "invalid_request", "The session request is not valid.");
    const { purpose, mode, roomCode, socketId } = parsed.data;
    const role = roleOf(res);
    const visitor = visitorOf(res);
    const limited = role === "visitor" && !signSpeak.mock;

    if (purpose === "question") {
      const room = roomCode ? hub.get(roomCode) : undefined;
      const ownsRoom = room?.status === "live" && (role !== "visitor" || (visitor !== undefined && room.presentation.ownerId === visitor));
      if (!ownsRoom && (!room || room.status !== "live" || !socketId || room.activeAskerId !== socketId)) {
        return sendError(res, 403, "not_your_turn", "Wait until it is your turn to ask.");
      }
      if (limited && !limits.take(visitor!, "question", config.VISITOR_QUESTIONS_PER_DAY)) {
        return sendError(res, 429, "daily_limit", "You have asked the most questions allowed today on this device. Type your question instead.");
      }
    } else if (limited && !limits.take(visitor!, "live", config.VISITOR_SESSIONS_PER_DAY, config.ALL_VISITORS_SESSIONS_PER_DAY)) {
      log?.record({ type: "limit_reached", v: visitor!, props: { kind: "live" } });
      return sendError(res, 429, "daily_limit", "Today's free live sessions are used up. You can still type lines to speak, or come back tomorrow.");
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
      log?.record({ type: "sign_speak_session", v: role === "visitor" ? (visitor ?? "unknown") : "team", props: { purpose, mock: signSpeak.mock } });
      const maxSessionSeconds = limited ? Math.min(config.MAX_SESSION_SECONDS, config.VISITOR_SESSION_SECONDS) : config.MAX_SESSION_SECONDS;
      res.json({
        ...minted,
        mock: signSpeak.mock,
        limits: purpose === "question" ? QUESTION_LIMITS : { maxSessionSeconds, idleHangupSeconds: config.IDLE_HANGUP_SECONDS },
      } satisfies RealtimeSecretResponse);
    } catch (error) {
      if (!(error instanceof SignSpeakError)) throw error;
      logger.warn(`Minting failed: ${error.code} (request ${error.requestId ?? "unknown"})`);
      sendError(res, 502, error.code, `Sign-Speak: ${error.message}`);
    }
  });
}
