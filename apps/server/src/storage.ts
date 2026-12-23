import { constants } from "node:fs";
import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { EventLog, type UsageLog } from "./analytics/eventLog";
import { PgEventLog } from "./analytics/pgEventLog";
import type { Config } from "./config";
import { connectPostgres, databaseHost } from "./db/postgres";
import { logger } from "./logger";
import { JsonStore, type PresentationStore } from "./store/jsonStore";
import { PgStore } from "./store/pgStore";

/**
 * Where talks and usage events live: Postgres when DATABASE_URL is set (free hosts wipe
 * their disks), otherwise files in DATA_DIR (default apps/server/data).
 */
export async function openStorage(config: Config, defaultDir: string): Promise<{ store: PresentationStore; log: UsageLog }> {
  if (config.DATABASE_URL) {
    const host = databaseHost(config.DATABASE_URL);
    try {
      const { sql } = await connectPostgres(config.DATABASE_URL);
      logger.info(`Saving talks and usage in Postgres at ${host}`);
      return { store: new PgStore(sql), log: new PgEventLog(sql) };
    } catch (error) {
      throw new Error(`Cannot connect to the database at ${host}: ${error instanceof Error ? error.message : String(error)}. Check DATABASE_URL.`, { cause: error });
    }
  }
  const dataDir = config.DATA_DIR ? path.resolve(config.DATA_DIR) : defaultDir;
  try {
    await mkdir(dataDir, { recursive: true });
    await access(dataDir, constants.W_OK);
  } catch {
    throw new Error(
      `Cannot write to DATA_DIR "${dataDir}". On Render, set DATABASE_URL to a free Postgres, attach a disk with this mount path (paid instances), or remove DATA_DIR to keep data in the app folder (lost on every deploy).`,
    );
  }
  logger.info(`Saving talks in ${dataDir}`);
  return { store: new JsonStore(path.join(dataDir, "presentations")), log: new EventLog(path.join(dataDir, "usage")) };
}
