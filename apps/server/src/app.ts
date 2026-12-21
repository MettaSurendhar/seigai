import { existsSync } from "node:fs";
import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import type { Config } from "./config";
import { sendError } from "./http";
import { logger } from "./logger";
import { requirePasscode } from "./middleware/passcode";
import { healthRoutes } from "./routes/health";
import { presentationRoutes } from "./routes/presentations";
import { realtimeRoutes } from "./routes/realtime";
import { usageRoutes } from "./routes/usage";
import type { SignSpeakServices } from "./signspeak";
import type { PresentationStore } from "./store/jsonStore";

type AppOptions = {
  config: Config;
  store: PresentationStore;
  signSpeak: SignSpeakServices;
  /** Built web app. Served when the folder exists. */
  webDir?: string;
};

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number((error as { status?: unknown }).status);
  if (status >= 400 && status < 500) {
    return sendError(res, status, "bad_request", "The request could not be read.");
  }
  logger.error("Request failed:", error);
  sendError(res, 500, "internal_error", "Something went wrong on the server. Try again.");
};

export function createApp({ config, store, signSpeak, webDir }: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  // Render and Railway put one proxy in front; this makes req.ip the real client.
  if (config.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(express.json());

  const presenter = requirePasscode(config);
  app.use("/api/health", healthRoutes(signSpeak.mock));
  app.use("/api/presentations", presenter, presentationRoutes(store));
  app.use("/api/realtime", presenter, realtimeRoutes({ config, signSpeak }));
  app.use("/api/usage", presenter, usageRoutes(signSpeak));
  app.use("/api", (_req, res) => sendError(res, 404, "not_found", "No such API route."));

  if (webDir && existsSync(path.join(webDir, "index.html"))) {
    app.use(express.static(webDir));
    // Client-side routes such as /p/demo-talk/live all load the same page.
    app.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: webDir }));
  }

  app.use(handleError);
  return app;
}
