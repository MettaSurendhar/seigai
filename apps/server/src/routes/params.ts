import type { Request, Response } from "express";
import { idSchema } from "@signstage/shared";
import type { z } from "zod";
import type { Presentation } from "@signstage/shared";
import { sendError } from "../http";
import { canEdit } from "../middleware/passcode";
import type { PresentationStore } from "../store/jsonStore";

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

/** The :id talk if this caller may use it; otherwise sends a 404 (never reveals other talks). */
export async function ownedPresentation(store: PresentationStore, req: Request, res: Response): Promise<Presentation | undefined> {
  const id = presentationId(req, res);
  if (!id) return undefined;
  const presentation = await store.get(id);
  if (!presentation || !canEdit(presentation, res)) {
    notFound(res);
    return undefined;
  }
  return presentation;
}
