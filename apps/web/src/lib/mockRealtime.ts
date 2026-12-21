import type { RealtimeSecretResponse } from "@signstage/shared";
import type { Fixture, RawEvent } from "./realtime/events";
import type { Transport } from "./realtime/transport";

/**
 * Replays a recorded or written event log with its timing. No network, no camera.
 * Where the log shows a client event (for example slr.start in manual mode), the
 * replay waits until the app sends that event.
 */
export class MockRealtime implements Transport {
  private closed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private wake?: () => void;
  /** Client events sent before the replay reached them. */
  private readonly sent: string[] = [];
  private waitingFor?: string;

  constructor(
    private readonly fixture: Fixture,
    /** 2 plays twice as fast. */
    private readonly speed = 1,
  ) {}

  async open(_secret: RealtimeSecretResponse, emit: (event: RawEvent) => void): Promise<void> {
    void this.play(emit);
  }

  send(event: RawEvent): void {
    if (this.closed) return;
    this.sent.push(event.type);
    if (event.type === this.waitingFor) this.wake?.();
  }

  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.timer);
    this.wake?.();
  }

  closeOnUnload(): void {
    void this.close();
  }

  private async play(emit: (event: RawEvent) => void): Promise<void> {
    let last = 0;
    for (const { at, dir, event } of this.fixture.events) {
      if (this.closed) return;
      if (dir === "out") {
        await this.waitForClient(event.type);
        last = at;
        continue;
      }
      if (dir !== "in") continue;
      await this.sleep((at - last) / this.speed);
      last = at;
      if (this.closed) return;
      emit(event);
    }
  }

  private waitForClient(type: string): Promise<void> {
    const index = this.sent.indexOf(type);
    if (index >= 0) {
      this.sent.splice(index, 1);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waitingFor = type;
      this.wake = () => {
        const i = this.sent.indexOf(type);
        if (i >= 0) this.sent.splice(i, 1);
        this.waitingFor = undefined;
        this.wake = undefined;
        resolve();
      };
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.wake = resolve;
      this.timer = setTimeout(() => {
        this.wake = undefined;
        resolve();
      }, Math.max(0, ms));
    });
  }
}
