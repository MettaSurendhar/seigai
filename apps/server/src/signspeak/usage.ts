import { z } from "zod";
import type { SignSpeakRequest } from "./client";

export type Usage = { usedSeconds: number; limitSeconds: number | null };

/** Reads quota use. Real and mock versions exist. */
export interface UsageReader {
  read(): Promise<Usage>;
}

const usageResponseSchema = z.object({
  quota: z.object({
    input_seconds: z.object({
      limit_seconds: z.number().nullable(),
      used_seconds: z.number(),
    }),
  }),
});

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;
const CACHE_MS = 60_000;

/** GET /usage, cached for a minute so the guard and meter stay cheap. */
export class SignSpeakUsage implements UsageReader {
  private cached?: { at: number; usage: Usage };

  constructor(
    private readonly request: SignSpeakRequest,
    private readonly now: () => number = Date.now,
  ) {}

  async read(): Promise<Usage> {
    const now = this.now();
    if (this.cached && now - this.cached.at < CACHE_MS) return this.cached.usage;
    const startTime = Math.floor(now / 1000) - THIRTY_DAYS_SECONDS;
    const raw = await this.request(`/usage?start_time=${startTime}&bucket=day`);
    const { input_seconds } = usageResponseSchema.parse(raw).quota;
    const usage = { usedSeconds: input_seconds.used_seconds, limitSeconds: input_seconds.limit_seconds };
    this.cached = { at: now, usage };
    return usage;
  }
}
