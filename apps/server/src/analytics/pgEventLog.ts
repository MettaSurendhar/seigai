import type { UsageEvent } from "@signstage/shared";
import { SQL, type Sql } from "../db/postgres";
import { logger } from "../logger";
import type { UsageLog } from "./eventLog";

/** Usage events in Postgres: one row each, read back by time for /usage. */
export class PgEventLog implements UsageLog {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly sql: Sql, private readonly now: () => number = Date.now) {}

  record(event: Omit<UsageEvent, "t"> & { t?: number }): void {
    const full: UsageEvent = { ...event, t: event.t ?? this.now() };
    this.queue = this.queue
      .then(async () => {
        await this.sql(SQL.insertEvent, [full.t, JSON.stringify(full)]);
      })
      .catch((error: Error) => logger.warn("Usage log write failed:", error.message));
  }

  flush(): Promise<void> {
    return this.queue;
  }

  async read(sinceMs = 0): Promise<UsageEvent[]> {
    await this.flush();
    const { rows } = await this.sql(SQL.readEvents, [sinceMs]);
    return rows.map((row) => row.data as UsageEvent).filter((e) => typeof e?.t === "number" && typeof e.type === "string");
  }
}
