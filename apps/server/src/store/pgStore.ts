import { presentationSchema, type Presentation } from "@signstage/shared";
import { SQL, type Sql } from "../db/postgres";
import { logger } from "../logger";
import type { PresentationStore } from "./jsonStore";

/**
 * Presentations in Postgres, one JSON row each. This server is the only writer, so the
 * rows are read once into memory and every write goes to the database, then the cache.
 */
export class PgStore implements PresentationStore {
  private cache?: Promise<Map<string, Presentation>>;
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(private readonly sql: Sql) {}

  private all(): Promise<Map<string, Presentation>> {
    this.cache ??= this.load().catch((error: unknown) => {
      this.cache = undefined; // try again on the next request
      throw error;
    });
    return this.cache;
  }

  private async load(): Promise<Map<string, Presentation>> {
    const { rows } = await this.sql(SQL.listPresentations);
    const map = new Map<string, Presentation>();
    for (const row of rows) {
      const parsed = presentationSchema.safeParse(row.data);
      if (parsed.success) map.set(parsed.data.id, parsed.data);
      else logger.warn("Skipped a stored presentation that no longer matches the schema");
    }
    return map;
  }

  /** One change at a time per presentation, so concurrent edits are not lost. */
  private queue<T>(id: string, task: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(id) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(task);
    this.locks.set(id, next);
    void next.finally(() => {
      if (this.locks.get(id) === next) this.locks.delete(id);
    }).catch(() => undefined);
    return next;
  }

  private async write(presentation: Presentation): Promise<void> {
    await this.sql(SQL.upsertPresentation, [presentation.id, JSON.stringify(presentation)]);
    (await this.all()).set(presentation.id, presentation);
  }

  async list(): Promise<Presentation[]> {
    return [...(await this.all()).values()];
  }

  async get(id: string): Promise<Presentation | undefined> {
    return (await this.all()).get(id);
  }

  async save(presentation: Presentation): Promise<void> {
    const valid = presentationSchema.parse(presentation);
    await this.queue(valid.id, () => this.write(valid));
  }

  async update(id: string, change: (current: Presentation) => Presentation): Promise<Presentation | undefined> {
    return this.queue(id, async () => {
      const current = await this.get(id);
      if (!current) return undefined;
      const next = presentationSchema.parse({ ...change(current), id, updatedAt: new Date().toISOString() });
      await this.write(next);
      return next;
    });
  }

  async delete(id: string): Promise<boolean> {
    return this.queue(id, async () => {
      const map = await this.all();
      if (!map.has(id)) return false;
      await this.sql(SQL.deletePresentation, [id]);
      map.delete(id);
      return true;
    });
  }
}
