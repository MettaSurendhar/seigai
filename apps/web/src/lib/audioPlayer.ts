/** Short silent WAV, played from the Join tap to unlock audio on phones. */
function silentWav(): string {
  const samples = 800;
  const buf = new DataView(new ArrayBuffer(44 + samples));
  const text = (at: number, s: string) => [...s].forEach((c, i) => buf.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  buf.setUint32(4, 36 + samples, true);
  text(8, "WAVEfmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true); // PCM
  buf.setUint16(22, 1, true); // mono
  buf.setUint32(24, 8000, true);
  buf.setUint32(28, 8000, true);
  buf.setUint16(32, 1, true);
  buf.setUint16(34, 8, true);
  text(36, "data");
  buf.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) buf.setUint8(44 + i, 128);
  let binary = "";
  new Uint8Array(buf.buffer).forEach((b) => (binary += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export type PlayerState = { playingLineId?: string; backlog: number; blocked: boolean };

type AudioLike = Pick<HTMLAudioElement, "play" | "pause" | "src" | "volume" | "playbackRate" | "onended" | "onerror">;

const CATCH_UP_BACKLOG = 3;
const MAX_RATE = 1.3;

/**
 * Plays the presenter's lines one at a time, in order (docs/04 §5). One audio
 * element is reused, because phones only allow the element unlocked by a tap.
 */
export class AudioPlayer {
  volume = 1;
  /** The presenter's chosen speed. */
  rate = 1;
  private queue: { lineId: string; url: string }[] = [];
  private playing?: string;
  private blocked = false;
  private readonly audio: AudioLike;

  constructor(
    private readonly onChange: (state: PlayerState) => void = () => undefined,
    audio?: AudioLike,
  ) {
    this.audio = audio ?? new Audio();
  }

  /** Call from a tap or click. */
  async unlock(): Promise<boolean> {
    this.audio.src = silentWav();
    try {
      await this.audio.play();
      this.blocked = false;
      return true;
    } catch {
      this.blocked = true;
      return false;
    } finally {
      this.notify();
    }
  }

  enqueue(lineId: string, url: string): void {
    this.queue.push({ lineId, url });
    if (!this.playing) void this.next();
    else this.notify();
  }

  /** Hold pressed: silence now and forget queued lines. */
  stop(): void {
    this.queue = [];
    this.playing = undefined;
    this.audio.onended = null;
    this.audio.pause();
    this.notify();
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  /** The element that plays, for a level meter. */
  get element(): AudioLike {
    return this.audio;
  }

  /** Sends sound to a chosen output (Chrome and Edge). Returns false where unsupported. */
  async setOutput(deviceId: string): Promise<boolean> {
    const el = this.audio as AudioLike & { setSinkId?: (id: string) => Promise<void> };
    if (!el.setSinkId) return false;
    await el.setSinkId(deviceId);
    return true;
  }

  /** Plays a one-off clip (test sound) through the same element and output. */
  async playClip(url: string): Promise<void> {
    this.stop();
    this.audio.src = url;
    this.audio.volume = this.volume;
    this.audio.playbackRate = 1;
    await this.audio.play();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.audio.volume = volume;
  }

  /** Speeds up a little when lines pile up, so the audience catches up. */
  currentRate(): number {
    return this.queue.length > CATCH_UP_BACKLOG ? Math.min(MAX_RATE, this.rate * 1.1) : this.rate;
  }

  private async next(): Promise<void> {
    const item = this.queue.shift();
    this.playing = item?.lineId;
    this.notify();
    if (!item) return;
    this.audio.onended = () => void this.next();
    this.audio.onerror = () => void this.next();
    this.audio.src = item.url;
    this.audio.volume = this.volume;
    this.audio.playbackRate = this.currentRate();
    try {
      await this.audio.play();
      if (this.blocked) {
        this.blocked = false;
        this.notify();
      }
    } catch {
      // Autoplay was refused: show "tap to turn on sound" and keep going with captions.
      this.blocked = true;
      if (this.playing === item.lineId) void this.next();
    }
  }

  private notify(): void {
    this.onChange({ playingLineId: this.playing, backlog: this.queue.length, blocked: this.blocked });
  }
}
