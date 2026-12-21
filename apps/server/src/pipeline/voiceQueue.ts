import type { HoldMode, Line, LineStatus } from "@signstage/shared";

export type Speech = { mp3: Buffer; durationMs: number };

export type VoiceQueueDeps = {
  synthesize: (text: string) => Promise<Speech>;
  /** Presenter: a line changed status. */
  onLine: (line: Line) => void;
  /** Audience: play this line now (they queue it locally). */
  onPlay: (line: Line, mp3: Buffer) => void;
  /** Audience: stop all audio at once. */
  onStop: () => void;
  onError: (code: string, message: string) => void;
  /** Current speech speed (playbackRate). */
  rate: () => number;
  now?: () => number;
};

type Entry = {
  line: Line;
  speech: Promise<Speech | undefined>;
  delay: Promise<void>;
  timers: ReturnType<typeof setTimeout>[];
  endAt?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const MAX_LINES = 300;

/**
 * Per-room voice queue (docs/04 §5): send delay, hold (queue or drop), strict
 * arrival order. Speech is generated during the send delay to hide latency.
 */
export class VoiceQueue {
  sendDelayMs: number;
  holdMode: HoldMode = "queue";
  private hold = false;
  private entries: Entry[] = [];
  private held: Entry[] = [];
  private chain: Promise<void> = Promise.resolve();
  /** When the audience will have finished everything sent so far. */
  private playheadEnd = 0;
  private readonly now: () => number;

  constructor(
    private readonly deps: VoiceQueueDeps,
    sendDelayMs = 1000,
  ) {
    this.sendDelayMs = sendDelayMs;
    this.now = deps.now ?? Date.now;
  }

  get isHeld(): boolean {
    return this.hold;
  }

  get lines(): Line[] {
    return this.entries.map((e) => ({ ...e.line }));
  }

  has(id: string): boolean {
    return this.entries.some((e) => e.line.id === id);
  }

  add(line: Omit<Line, "status">): void {
    if (this.has(line.id)) return;
    const entry: Entry = {
      line: { ...line, status: "pending" },
      speech: this.deps.synthesize(line.text).catch((error: Error & { code?: string }) => {
        this.deps.onError(error.code ?? "tts_failed", `Speech failed: ${error.message}`);
        return undefined;
      }),
      delay: sleep(this.sendDelayMs),
      timers: [],
    };
    this.entries.push(entry);
    if (this.entries.length > MAX_LINES) this.entries.shift();
    this.emit(entry);
    this.chain = this.chain.then(() => this.process(entry));
  }

  /** The presenter cancels a line that has not been spoken yet. */
  drop(id: string): boolean {
    const entry = this.entries.find((e) => e.line.id === id);
    if (!entry || (entry.line.status !== "pending" && entry.line.status !== "held")) return false;
    this.held = this.held.filter((e) => e !== entry);
    this.setStatus(entry, "dropped");
    return true;
  }

  setHold(on: boolean, mode: HoldMode = this.holdMode): void {
    this.holdMode = mode;
    if (on === this.hold) return;
    this.hold = on;
    if (on) {
      this.deps.onStop();
      const now = this.now();
      this.playheadEnd = now;
      // Lines playing or waiting on audience devices were just cut off.
      for (const entry of this.entries) {
        if (entry.endAt === undefined || entry.endAt <= now) continue;
        entry.timers.forEach(clearTimeout);
        entry.timers = [];
        entry.endAt = undefined;
        this.park(entry);
      }
      return;
    }
    const release = this.held.sort((a, b) => a.line.createdAt - b.line.createdAt);
    this.held = [];
    this.chain = this.chain.then(async () => {
      for (const entry of release) if (entry.line.status === "held") await this.release(entry);
    });
  }

  /** Stops everything (session ended). */
  close(): void {
    for (const entry of this.entries) entry.timers.forEach(clearTimeout);
    this.held = [];
  }

  /** Waits until every queued line is handled (tests). */
  idle(): Promise<void> {
    return this.chain;
  }

  private async process(entry: Entry): Promise<void> {
    await entry.delay;
    if (entry.line.status === "dropped") return;
    if (this.hold) return this.park(entry);
    await this.release(entry);
  }

  private park(entry: Entry): void {
    if (this.holdMode === "queue") {
      this.setStatus(entry, "held");
      if (!this.held.includes(entry)) this.held.push(entry);
    } else this.setStatus(entry, "dropped");
  }

  private async release(entry: Entry): Promise<void> {
    const speech = await entry.speech;
    if (entry.line.status === "dropped") return;
    if (!speech) return this.setStatus(entry, "dropped");
    if (this.hold) return this.park(entry);

    const now = this.now();
    const start = Math.max(now, this.playheadEnd);
    const end = start + speech.durationMs / this.deps.rate();
    this.playheadEnd = end;
    entry.endAt = end;
    entry.line.delayMs ??= now - entry.line.createdAt;
    this.deps.onPlay({ ...entry.line }, speech.mp3);
    const at = (ms: number, status: LineStatus) =>
      entry.timers.push(setTimeout(() => this.setStatus(entry, status), Math.max(0, ms - now)));
    if (start <= now) this.setStatus(entry, "speaking");
    else at(start, "speaking");
    at(end, "spoken");
  }

  private setStatus(entry: Entry, status: LineStatus): void {
    if (entry.line.status === status) return;
    entry.line.status = status;
    this.emit(entry);
  }

  private emit(entry: Entry): void {
    this.deps.onLine({ ...entry.line });
  }
}
