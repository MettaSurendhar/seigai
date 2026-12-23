import { appendFile, mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { UsageEvent } from "@signstage/shared";
import { logger } from "../logger";

export type { UsageEvent };

/** Where usage events go: daily files (EventLog) or Postgres (PgEventLog). */
export interface UsageLog {
  record(event: Omit<UsageEvent, "t"> & { t?: number }): void;
  /** Waits for pending writes (tests and shutdown). */
  flush(): Promise<void>;
  /** Events since `sinceMs` (all when 0), oldest first. */
  read(sinceMs?: number): Promise<UsageEvent[]>;
}

/** Append-only daily files: <dir>/usage-YYYY-MM-DD.jsonl. */
export class EventLog implements UsageLog {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly dir: string, private readonly now: () => number = Date.now) {}

  record(event: Omit<UsageEvent, "t"> & { t?: number }): void {
    const full: UsageEvent = { ...event, t: event.t ?? this.now() };
    const file = path.join(this.dir, `usage-${new Date(full.t).toISOString().slice(0, 10)}.jsonl`);
    this.queue = this.queue
      .then(async () => {
        await mkdir(this.dir, { recursive: true });
        await appendFile(file, JSON.stringify(full) + "\n", "utf8");
      })
      .catch((error: Error) => logger.warn("Usage log write failed:", error.message));
  }

  /** Waits for pending writes (tests and shutdown). */
  flush(): Promise<void> {
    return this.queue;
  }

  /** Events since `sinceMs` (all when 0). Skips broken lines. */
  async read(sinceMs = 0): Promise<UsageEvent[]> {
    await this.flush();
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch {
      return [];
    }
    const sinceDay = sinceMs ? new Date(sinceMs).toISOString().slice(0, 10) : "";
    const files = names.filter((n) => /^usage-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n) && n.slice(6, 16) >= sinceDay).sort();
    const events: UsageEvent[] = [];
    for (const name of files) {
      const text = await readFile(path.join(this.dir, name), "utf8");
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        try {
          const e = JSON.parse(line) as UsageEvent;
          if (e.t >= sinceMs) events.push(e);
        } catch {
          // A partial line from a crash: ignore it.
        }
      }
    }
    return events;
  }
}
