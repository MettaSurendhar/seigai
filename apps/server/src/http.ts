import type { ApiErrorBody } from "@signstage/shared";
import type { Response } from "express";

export function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } } satisfies ApiErrorBody);
}
