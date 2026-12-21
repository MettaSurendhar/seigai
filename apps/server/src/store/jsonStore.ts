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

  constructor(private readonly dir: string) {}

  async list(): Promise<Presentation[]> {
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
          return await this.get(id);
        } catch {
          logger.error(`Skipping unreadable presentation file: ${id}.json`);
          return undefined;
        }
      }),
    );
    return loaded.filter((p) => p !== undefined);
  }

  /** Returns undefined if there is no such file; throws if the file is corrupt. */
  async get(id: string): Promise<Presentation | undefined> {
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
    const previous = this.writes.get(valid.id) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(() => this.write(valid));
    this.writes.set(valid.id, write);
    try {
      await write;
    } finally {
      if (this.writes.get(valid.id) === write) this.writes.delete(valid.id);
    }
  }

  private async write(presentation: Presentation): Promise<void> {
    const file = this.fileFor(presentation.id);
    const temp = `${file}.${randomUUID()}.tmp`;
    await mkdir(this.dir, { recursive: true });
    try {
      await writeFile(temp, JSON.stringify(presentation, null, 2), "utf8");
      await renameWithRetry(temp, file);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }

  private fileFor(id: string): string {
    return path.join(this.dir, `${idSchema.parse(id)}.json`);
  }
}
