import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler, Response } from "express";
import type { Config } from "../config";
import { sendError } from "../http";

const digest = (value: string) => createHash("sha256").update(value).digest();
const matches = (a: string, b: string | undefined) => b !== undefined && b !== "" && timingSafeEqual(digest(a), digest(b));

/** admin: everything, no limits. presenter: team passcode. visitor: anonymous device. */
export type Role = "admin" | "presenter" | "visitor";

export function passcodeRole(passcode: string, config: Config): Exclude<Role, "visitor"> | undefined {
  if (!passcode) return undefined;
  // Check both, always, so timing does not reveal which one matched.
  const admin = matches(passcode, config.ADMIN_PASSCODE);
  const presenter = matches(passcode, config.PRESENTER_PASSCODE);
  return admin ? "admin" : presenter ? "presenter" : undefined;
}

/** The web app URI-encodes the header, because headers cannot carry every character. */
export function decodeHeader(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validVisitorId = (value: unknown): string | undefined =>
  typeof value === "string" && VISITOR_ID.test(value) ? value.toLowerCase() : undefined;

export const roleOf = (res: Response): Role => res.locals.role as Role;
export const visitorOf = (res: Response): string | undefined => res.locals.visitorId as string | undefined;

/** Who is calling: a passcode holder, or an anonymous device (x-visitor-id). */
export function identify(config: Config): RequestHandler {
  return (req, res, next) => {
    const sent = decodeHeader(req.get("x-presenter-passcode") ?? "");
    const role = passcodeRole(sent, config);
    if (sent && !role) return sendError(res, 401, "invalid_passcode", "That passcode is not right. Try again.");
    res.locals.role = role ?? "visitor";
    res.locals.visitorId = validVisitorId(req.get("x-visitor-id"));
    if (!role && !res.locals.visitorId) return sendError(res, 400, "visitor_required", "Reload the page and try again.");
    next();
  };
}

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (roleOf(res) === "admin") return next();
  sendError(res, 401, "admin_only", "Enter the admin passcode to see this page.");
};

/** Passcode holders reach team talks; a device reaches only the talks it owns. */
export function canEdit(p: { ownerId?: string }, res: Response): boolean {
  const role = roleOf(res);
  if (role === "admin") return true;
  if (role === "presenter") return !p.ownerId;
  return p.ownerId !== undefined && p.ownerId === visitorOf(res);
}
