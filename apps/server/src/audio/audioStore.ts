import { randomUUID } from "node:crypto";

const LIFETIME_MS = 5 * 60_000;

/** Generated speech, served briefly at /api/audio/:id so sockets carry only a URL. */
export class AudioStore {
  private readonly clips = new Map<string, { mp3: Buffer; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  put(mp3: Buffer): string {
    this.sweep();
    const id = randomUUID();
    this.clips.set(id, { mp3, expiresAt: this.now() + LIFETIME_MS });
    return id;
  }

  get(id: string): Buffer | undefined {
    const clip = this.clips.get(id);
    if (!clip || clip.expiresAt <= this.now()) return undefined;
    return clip.mp3;
  }

  private sweep(): void {
    const now = this.now();
    for (const [id, clip] of this.clips) if (clip.expiresAt <= now) this.clips.delete(id);
  }
}
