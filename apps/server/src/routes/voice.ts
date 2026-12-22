import { Router } from "express";
import { voicePreviewRequestSchema } from "@signstage/shared";
import { sendError } from "../http";
import { logger } from "../logger";
import type { DailyLimits } from "../limits/dailyLimits";
import { roleOf, visitorOf } from "../middleware/passcode";
import { rateLimit } from "../middleware/rateLimit";
import { SignSpeakError } from "../signspeak/client";
import type { SignSpeakServices } from "../signspeak";
import { parseBody } from "./params";

const CACHE_SIZE = 20;

/** Voice previews. Recent ones are cached: generated audio uses quota. */
export function voiceRoutes(signSpeak: SignSpeakServices, limits?: DailyLimits, perDay = 20): Router {
  const cache = new Map<string, Buffer>();
  return Router().post("/preview", rateLimit({ limit: 10, windowMs: 60_000 }), async (req, res) => {
    const body = parseBody(voicePreviewRequestSchema, req, res);
    if (!body) return;
    const { voice, text } = body;
    const key = `${voice.provider}|${voice.gender}|${voice.tone}|${text}`;
    let mp3 = cache.get(key);
    const visitor = visitorOf(res);
    if (!mp3 && limits && !signSpeak.mock && roleOf(res) === "visitor" && visitor && !limits.take(visitor, "preview", perDay)) {
      return sendError(res, 429, "daily_limit", "Today's voice previews on this device are used up. Try again tomorrow.");
    }
    if (!mp3) {
      try {
        mp3 = (await signSpeak.tts.synthesize(text, voice)).mp3;
      } catch (error) {
        if (!(error instanceof SignSpeakError)) throw error;
        logger.warn(`Voice preview failed: ${error.code}`);
        return sendError(res, error.status === 501 ? 501 : 502, error.code, `Sign-Speak: ${error.message}`);
      }
      cache.set(key, mp3);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
    }
    res.type("audio/mpeg").send(mp3);
  });
}
