import { existsSync } from "node:fs";
import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import type { UsageLog } from "./analytics/eventLog";
import { AudioStore } from "./audio/audioStore";
import type { Config } from "./config";
import type { LlmOptions } from "./pipeline/fixLine";
import { sendError } from "./http";
import { logger } from "./logger";
import { DailyLimits } from "./limits/dailyLimits";
import { identify, roleOf } from "./middleware/passcode";
import { analyticsRoutes } from "./routes/analytics";
import { healthRoutes } from "./routes/health";
import { dictionaryRoutes } from "./routes/dictionary";
import { presentationRoutes } from "./routes/presentations";
import { publicRoomRoutes } from "./routes/rooms";
import { realtimeRoutes } from "./routes/realtime";
import { usageRoutes } from "./routes/usage";
import { voiceRoutes } from "./routes/voice";
import { RoomHub } from "./rooms/roomHub";
import type { SignSpeakServices } from "./signspeak";
import type { PresentationStore } from "./store/jsonStore";

type AppOptions = {
  config: Config;
  store: PresentationStore;
  signSpeak: SignSpeakServices;
  hub?: RoomHub;
  audio?: AudioStore;
  llm?: LlmOptions;
  limits?: DailyLimits;
  /** Anonymous usage log. A throwaway one is used when not given (tests). */
  log?: UsageLog;
  /** Built web app. Served when the folder exists. */
  webDir?: string;
};

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number((error as { status?: unknown }).status);
  if (status === 413) {
    return sendError(res, 413, "payload_too_large", "That is too large to save. Try a smaller PDF.");
  }
  if (status >= 400 && status < 500) {
    return sendError(res, status, "bad_request", "The request could not be read.");
  }
  logger.error("Request failed:", error);
  sendError(res, 500, "internal_error", "Something went wrong on the server. Try again.");
};

export function createApp({ config, store, signSpeak, webDir, hub = new RoomHub(), audio = new AudioStore(), llm, limits = new DailyLimits(), log }: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  // Render and Railway put one proxy in front; this makes req.ip the real client.
  if (config.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      // Camera and microphone only for this site; nothing else.
      "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), payment=()",
    });
    next();
  });
  // Slide images are large; everything else stays small.
  app.use("/api/presentations/:id/slides", express.json({ limit: "40mb" }));
  app.use(express.json());

  // No sign-in: each device is identified by an anonymous id; passcodes are optional.
  const who = identify(config);
  app.use("/api/health", healthRoutes(signSpeak.mock, llm ? () => llm.fixer.pausedUntil?.() : undefined));
  app.use("/api", publicRoomRoutes(hub, audio));
  app.use("/api/presentations", who, presentationRoutes(store), dictionaryRoutes(store, signSpeak, llm));
  app.use("/api/voice", who, voiceRoutes(signSpeak, limits, config.VISITOR_PREVIEWS_PER_DAY));
  app.use("/api/realtime", who, realtimeRoutes({ config, signSpeak, hub, limits, log }));
  app.use("/api/usage", who, usageRoutes(signSpeak));
  app.get("/api/me", who, (_req, res) => {
    res.json({ role: roleOf(res) });
  });
  if (log) app.use("/api", who, analyticsRoutes(log));
  app.use("/api", (_req, res) => sendError(res, 404, "not_found", "No such API route."));

  if (webDir && existsSync(path.join(webDir, "index.html"))) {
    app.use(express.static(webDir));
    // Client-side routes such as /p/demo-talk/live all load the same page.
    app.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: webDir }));
  }

  app.use(handleError);
  return app;
}
