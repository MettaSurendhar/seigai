import { Router } from "express";
import type { UsageSummary } from "@signstage/shared";
import { sendError } from "../http";
import { SignSpeakError } from "../signspeak/client";
import type { SignSpeakServices } from "../signspeak";

export function usageRoutes(signSpeak: SignSpeakServices): Router {
  return Router().get("/", async (_req, res) => {
    try {
      const usage = await signSpeak.usage.read();
      res.json({ ...usage, mock: signSpeak.mock } satisfies UsageSummary);
    } catch (error) {
      if (!(error instanceof SignSpeakError)) throw error;
      sendError(res, 502, error.code, `Sign-Speak: ${error.message}`);
    }
  });
}
