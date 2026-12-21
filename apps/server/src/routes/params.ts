import type { Request, Response } from "express";
import { idSchema } from "@signstage/shared";
import type { z } from "zod";
import { sendError } from "../http";

/** The :id route parameter, or undefined (and a 404 sent) if it cannot be a presentation. */
export function presentationId(req: Request, res: Response): string | undefined {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) sendError(res, 404, "not_found", "That presentation does not exist.");
  return parsed.success ? parsed.data : undefined;
}

export const notFound = (res: Response) =>
  sendError(res, 404, "not_found", "That presentation does not exist.");

/** Parses a JSON body, or sends a 400 and returns undefined. */
export function parseBody<T extends z.ZodType>(schema: T, req: Request, res: Response): z.infer<T> | undefined {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    const where = parsed.error.issues[0]?.path.join(".") || "body";
    sendError(res, 400, "invalid_request", `The request is not valid (${where}).`);
    return undefined;
  }
  return parsed.data;
}
