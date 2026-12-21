import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createApp } from "./app";
import { createSignSpeakServices } from "./signspeak";
import { parseConfig } from "./config";
import { logger } from "./logger";
import { AudioStore } from "./audio/audioStore";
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

  const store = new JsonStore(path.join(serverRoot, "data", "presentations"));
  await seedDemo(store);

  const signSpeak = createSignSpeakServices(config);
  const webDir = path.join(repoRoot, "apps/web/dist");
  const hub = new RoomHub();
  const audio = new AudioStore();
  const app = createApp({ config, store, signSpeak, webDir, hub, audio });
  const server = createServer(app);
  attachSockets(server, { hub, store, config, signSpeak, audio });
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
