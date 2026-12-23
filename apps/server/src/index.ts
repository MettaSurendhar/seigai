import { constants } from "node:fs";
import { access, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createApp } from "./app";
import { createSignSpeakServices } from "./signspeak";
import { parseConfig } from "./config";
import { logger } from "./logger";
import { GroqLlmFixer } from "./pipeline/llmFixer";
import { EventLog } from "./analytics/eventLog";
import { AudioStore } from "./audio/audioStore";
import { DailyLimits } from "./limits/dailyLimits";
import { RoomHub } from "./rooms/roomHub";
import { attachSockets } from "./sockets";
import { JsonStore } from "./store/jsonStore";
import { seedDemo } from "./store/seed";

// Works from both src/ (dev) and dist/ (production): each sits directly in apps/server.
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(serverRoot, "../..");

async function main(): Promise<void> {
  dotenv.config({ path: path.join(repoRoot, ".env"), quiet: true });
  const config = parseConfig(process.env);

  const dataDir = config.DATA_DIR ? path.resolve(config.DATA_DIR) : path.join(serverRoot, "data");
  try {
    await mkdir(dataDir, { recursive: true });
    await access(dataDir, constants.W_OK);
  } catch {
    throw new Error(
      `Cannot write to DATA_DIR "${dataDir}". On Render, attach a disk with this mount path (Disks tab; needs a paid instance), or remove DATA_DIR to keep data in the app folder (lost on every deploy).`,
    );
  }
  const store = new JsonStore(path.join(dataDir, "presentations"));
  logger.info(`Saving talks in ${dataDir}`);
  await seedDemo(store);

  const signSpeak = createSignSpeakServices(config);
  const webDir = path.join(repoRoot, "apps/web/dist");
  const hub = new RoomHub();
  const audio = new AudioStore();
  const llm = config.CONTEXT_LLM_ENABLED
    ? {
        fixer: new GroqLlmFixer(config.GROQ_API_KEY ?? "", config.CONTEXT_LLM_MODEL, config.CONTEXT_LLM_TIMEOUT_MS),
        timeoutMs: config.CONTEXT_LLM_TIMEOUT_MS,
      }
    : undefined;
  if (llm) logger.info(`AI context fixer on (Groq, ${config.CONTEXT_LLM_MODEL})`);
  const limits = new DailyLimits();
  const log = new EventLog(path.join(dataDir, "usage"));
  const app = createApp({ config, store, signSpeak, webDir, hub, audio, llm, limits, log });
  const server = createServer(app);
  attachSockets(server, { hub, store, config, signSpeak, audio, llm, log });
  setInterval(() => hub.sweep(), 60_000).unref();

  server.on("error", (error: NodeJS.ErrnoException) => {
    logger.error(
      error.code === "EADDRINUSE"
        ? `Port ${config.PORT} is already in use. Stop the other program or change PORT.`
        : error.message,
    );
    process.exit(1);
  });
  // IPv4 only: on Windows a dual-stack bind can share a port with another program unnoticed.
  server.listen(config.PORT, "0.0.0.0", () => {
    const mode = config.MOCK_SIGN_SPEAK ? "mock mode" : "REAL mode, uses API minutes";
    logger.info(`Server on http://localhost:${config.PORT} (${mode})`);
  });
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
