import { Router } from "express";
import type { Health } from "@signstage/shared";

/** aiStatus: undefined when the AI step is off; otherwise when its rate limit lifts, if paused. */
export function healthRoutes(mock: boolean, aiStatus?: () => number | undefined): Router {
  return Router().get("/", (_req, res) => {
    res.json({ ok: true, mock, ai: Boolean(aiStatus), aiPausedUntil: aiStatus?.() } satisfies Health);
  });
}
