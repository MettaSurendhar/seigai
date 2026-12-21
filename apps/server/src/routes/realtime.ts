import { Router } from "express";
import {
  realtimeSecretRequestSchema,
  type RealtimeMode,
  type RealtimeSecretResponse,
} from "@signstage/shared";
import type { Config } from "../config";
import { sendError } from "../http";
import { logger } from "../logger";
import { roleOf } from "../middleware/passcode";
import { rateLimit } from "../middleware/rateLimit";
import { SignSpeakError } from "../signspeak/client";
import type { SignSpeakServices } from "../signspeak";

type Deps = { config: Config; signSpeak: SignSpeakServices };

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

export function realtimeRoutes(deps: Deps): Router {
  const { config, signSpeak } = deps;
  return Router().post(
    "/secret",
    rateLimit({ limit: 10, windowMs: 60_000 }),
    async (req, res) => {
      const parsed = realtimeSecretRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, 400, "invalid_request", "The session request is not valid.");
      }
      const { purpose, mode, roomCode } = parsed.data;
      if (purpose === "question") {
        return sendError(res, 501, "not_built", "Audience questions are not built yet.");
      }
      if (roleOf(res) !== "admin") {
        const blocked = await quotaBlocked(deps);
        if (blocked) return sendError(res, 429, "quota_reserve", blocked);
      }

      const startMode: RealtimeMode =
        mode === "auto" ? (config.SIGN_SPEAK_TRY_PREVIEW ? "A" : "C") : mode;
      try {
        const minted = await signSpeak.secrets.mintPresenter(startMode, {
          app: "signstage",
          purpose,
          room: roomCode ?? "dev",
        });
        logger.info(`Client secret minted for the presenter (mode ${minted.mode})`);
        res.json({
          ...minted,
          mock: signSpeak.mock,
          limits: {
            maxSessionSeconds: config.MAX_SESSION_SECONDS,
            idleHangupSeconds: config.IDLE_HANGUP_SECONDS,
          },
        } satisfies RealtimeSecretResponse);
      } catch (error) {
        if (!(error instanceof SignSpeakError)) throw error;
        logger.warn(`Minting failed: ${error.code} (request ${error.requestId ?? "unknown"})`);
        sendError(res, 502, error.code, `Sign-Speak: ${error.message}`);
      }
    },
  );
}
