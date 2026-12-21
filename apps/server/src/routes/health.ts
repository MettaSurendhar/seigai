import { Router } from "express";
import type { Health } from "@signstage/shared";

export function healthRoutes(mock: boolean): Router {
  return Router().get("/", (_req, res) => {
    res.json({ ok: true, mock } satisfies Health);
  });
}
