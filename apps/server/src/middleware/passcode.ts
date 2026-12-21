import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler, Response } from "express";
import type { Config } from "../config";
import { sendError } from "../http";

const digest = (value: string) => createHash("sha256").update(value).digest();
const matches = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export type Role = "admin" | "presenter";

export function passcodeRole(passcode: string, config: Config): Role | undefined {
  // Check both, always, so timing does not reveal which one matched.
  const admin = matches(passcode, config.ADMIN_PASSCODE);
  const presenter = matches(passcode, config.PRESENTER_PASSCODE);
  return admin ? "admin" : presenter ? "presenter" : undefined;
}

/** The web app URI-encodes the header, because headers cannot carry every character. */
function decodeHeader(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Set by requirePasscode. */
export const roleOf = (res: Response): Role => res.locals.role as Role;

export function requirePasscode(config: Config): RequestHandler {
  return (req, res, next) => {
    const role = passcodeRole(decodeHeader(req.get("x-presenter-passcode") ?? ""), config);
    if (!role) {
      return sendError(res, 401, "invalid_passcode", "That passcode is not right. Try again.");
    }
    res.locals.role = role;
    next();
  };
}
