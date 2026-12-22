import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { idSchema, presentationSchema, type Presentation } from "@signstage/shared";
import { logger } from "../logger";

export interface PresentationStore {
  list(): Promise<Presentation[]>;
  get(id: string): Promise<Presentation | undefined>;
  save(presentation: Presentation): Promise<void>;
  /** Read, change and write as one step, so concurrent edits are not lost. */
  update(
    id: string,
    change: (current: Presentation) => Presentation,
  ): Promise<Presentation | undefined>;
  delete(id: string): Promise<boolean>;
}

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code;

/** Windows briefly locks files that a scanner or reader has open, so retry a few times. */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      const locked = ["EPERM", "EACCES", "EBUSY"].includes(errorCode(error) ?? "");
      if (!locked || attempt === 5) throw error;
      await sleep(20 * attempt);
    }
  }
}

/** Stores each presentation as its own JSON file. */
export class JsonStore implements PresentationStore {
  private readonly writes = new Map<string, Promise<void>>();
  /** Filled on the first list(); kept in step with every write. */
  private cache?: Map<string, Presentation>;

  constructor(private readonly dir: string) {}

  async list(): Promise<Presentation[]> {
    if (this.cache) return [...this.cache.values()];
    const loaded = await this.readAll();
    this.cache = new Map(loaded.map((p) => [p.id, p]));
    return loaded;
  }

  private async readAll(): Promise<Presentation[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (error) {
      if (errorCode(error) === "ENOENT") return [];
      throw error;
    }
    const ids = names.filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));
    const loaded = await Promise.all(
      ids.map(async (id) => {
        try {
          return await this.readFile(id);
        } catch {
          logger.error(`Skipping unreadable presentation file: ${id}.json`);
          return undefined;
        }
      }),
    );
    return loaded.filter((p) => p !== undefined);
  }

  private async readFile(id: string): Promise<Presentation | undefined> {
    const file = this.fileFor(id);
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      throw error;
    }
    return presentationSchema.parse(JSON.parse(raw));
  }

  /** Returns undefined if there is no such file; throws if the file is corrupt. */
  async get(id: string): Promise<Presentation | undefined> {
    const cached = this.cache?.get(id);
    if (cached) return cached;
    const file = this.fileFor(id);
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      throw error;
    }
    return presentationSchema.parse(JSON.parse(raw));
  }

  /** Atomic: readers see the old file or the new one, never a partial one. */
  async save(presentation: Presentation): Promise<void> {
    const valid = presentationSchema.parse(presentation);
    await this.queue(valid.id, () => this.write(valid));
  }

  async update(
    id: string,
    change: (current: Presentation) => Presentation,
  ): Promise<Presentation | undefined> {
    return this.queue(id, async () => {
      const current = await this.get(id);
      if (!current) return undefined;
      const next = presentationSchema.parse({
        ...change(current),
        id,
        updatedAt: new Date().toISOString(),
      });
      await this.write(next);
      return next;
    });
  }

  async delete(id: string): Promise<boolean> {
    const file = this.fileFor(id);
    return this.queue(id, async () => {
      try {
        await rm(file);
        this.cache?.delete(id);
        return true;
      } catch (error) {
        if (errorCode(error) === "ENOENT") return false;
        throw error;
      }
    });
  }

  /** Runs tasks for one presentation one after another. */
  private queue<T>(id: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writes.get(id) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.writes.set(id, settled);
    void settled.then(() => {
      if (this.writes.get(id) === settled) this.writes.delete(id);
    });
    return run;
  }

  private async write(presentation: Presentation): Promise<void> {
    const file = this.fileFor(presentation.id);
    const temp = `${file}.${randomUUID()}.tmp`;
    await mkdir(this.dir, { recursive: true });
    try {
      await writeFile(temp, JSON.stringify(presentation, null, 2), "utf8");
      await renameWithRetry(temp, file);
      this.cache?.set(presentation.id, presentation);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }

  private fileFor(id: string): string {
    return path.join(this.dir, `${idSchema.parse(id)}.json`);
  }
}
